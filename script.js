// ใส่ Supabase Project URL และ Publishable/anon key ในช่องบนหน้าเว็บ
let supabaseClient = null;
let greenhousesCache = [];
let devicesCache = [];

const $ = (id) => document.getElementById(id);
const setMessage = (id, message, isError=false) => {
  const el = $(id); el.textContent = message; el.classList.toggle('error', isError);
};
const requireConnection = () => {
  if (!supabaseClient) throw new Error('กรุณา Connect to Supabase ก่อนใช้งาน');
};
const formatDate = (value) => new Date(value).toLocaleString('th-TH');

$('connectBtn').addEventListener('click', async () => {
  const url = $('supabaseUrl').value.trim();
  const key = $('supabaseKey').value.trim();
  if (!url || !key) return setMessage('connectionMessage', 'กรุณากรอก Project URL และ Publishable/anon key', true);
  try {
    supabaseClient = window.supabase.createClient(url, key);
    const { error } = await supabaseClient.from('greenhouses').select('greenhouse_id').limit(1);
    if (error) throw error;
    $('connectionBadge').textContent = 'CONNECTED';
    $('connectionBadge').classList.add('online');
    setMessage('connectionMessage', 'เชื่อมต่อ Supabase สำเร็จ');
    await refreshAll();
  } catch (error) {
    supabaseClient = null;
    $('connectionBadge').textContent = 'CONNECTION ERROR';
    $('connectionBadge').classList.remove('online');
    setMessage('connectionMessage', `เชื่อมต่อไม่สำเร็จ: ${error.message}`, true);
  }
});

async function refreshGreenhouses() {
  requireConnection();
  const { data, error } = await supabaseClient.from('greenhouses').select('*').order('greenhouse_id', {ascending:false});
  if (error) throw error;
  greenhousesCache = data || [];
  $('greenhouseList').classList.toggle('empty', !greenhousesCache.length);
  $('greenhouseList').innerHTML = greenhousesCache.length
    ? greenhousesCache.map(g => `<div class="record"><strong>${escapeHtml(g.greenhouse_name)}</strong><small>ID: ${g.greenhouse_id} · ${escapeHtml(g.location || 'ไม่ระบุสถานที่')}</small></div>`).join('')
    : 'ยังไม่มีข้อมูลโรงเรือน';
  $('deviceGreenhouse').innerHTML = '<option value="">-- เลือกโรงเรือน --</option>' +
    greenhousesCache.map(g => `<option value="${g.greenhouse_id}">${escapeHtml(g.greenhouse_name)}</option>`).join('');
}
async function refreshDevices() {
  requireConnection();
  const { data, error } = await supabaseClient.from('devices')
    .select('device_id,device_name,device_type,status,greenhouse_id,greenhouses(greenhouse_name)')
    .order('device_id', {ascending:false});
  if (error) throw error;
  devicesCache = data || [];
  $('deviceList').classList.toggle('empty', !devicesCache.length);
  $('deviceList').innerHTML = devicesCache.length
    ? devicesCache.map(d => `<div class="record"><strong>${escapeHtml(d.device_name)}</strong><small>ID: ${d.device_id} · ${escapeHtml(d.device_type)} · ${escapeHtml(d.greenhouses?.greenhouse_name || '')}</small></div>`).join('')
    : 'ยังไม่มีข้อมูลอุปกรณ์';
  const options = (filter) => devicesCache.filter(d => filter(d)).map(d => `<option value="${d.device_id}">${escapeHtml(d.device_name)} (#${d.device_id})</option>`).join('');
  $('sensorDevice').innerHTML = '<option value="">-- เลือกอุปกรณ์ --</option>' + options(d => ['sensor','esp32'].includes(d.device_type));
  $('actuatorDevice').innerHTML = '<option value="">-- เลือกอุปกรณ์ --</option>' + options(d => ['actuator','esp32'].includes(d.device_type));
}
async function refreshSensors() {
  requireConnection();
  const { data, error } = await supabaseClient.from('sensor_logs')
    .select('sensor_id,temperature,humidity,ldr,vr,recorded_at')
    .order('recorded_at', {ascending:false}).limit(10);
  if (error) throw error;
  $('sensorTable').innerHTML = data?.length ? data.map(s =>
    `<tr><td>${formatDate(s.recorded_at)}</td><td>${s.temperature ?? '-'}</td><td>${s.humidity ?? '-'}</td><td>${s.ldr ?? '-'}</td><td>${s.vr ?? '-'}</td></tr>`
  ).join('') : '<tr><td colspan="5">ยังไม่มีข้อมูล</td></tr>';
  if (data?.length) {
    const latest = data[0];
    $('statTemp').textContent = `${latest.temperature ?? '--'} °C`;
    $('statHumidity').textContent = `${latest.humidity ?? '--'} %`;
    $('statLdr').textContent = latest.ldr ?? '--';
    $('statVr').textContent = latest.vr ?? '--';
  }
}
async function refreshActuators() {
  requireConnection();
  const { data, error } = await supabaseClient.from('actuator_logs')
    .select('actuator_id,pump_status,led_brightness,recorded_at')
    .order('recorded_at', {ascending:false}).limit(10);
  if (error) throw error;
  $('actuatorTable').innerHTML = data?.length ? data.map(a =>
    `<tr><td>${formatDate(a.recorded_at)}</td><td>${a.pump_status ? 'เปิด' : 'ปิด'}</td><td>${a.led_brightness}%</td></tr>`
  ).join('') : '<tr><td colspan="3">ยังไม่มีข้อมูล</td></tr>';
}
async function refreshAll() {
  try {
    await refreshGreenhouses();
    await refreshDevices();
    await refreshSensors();
    await refreshActuators();
  } catch (error) { setMessage('connectionMessage', `โหลดข้อมูลไม่สำเร็จ: ${error.message}`, true); }
}

$('greenhouseForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    requireConnection();
    const payload = {
      greenhouse_name: $('greenhouseName').value.trim(),
      location: $('greenhouseLocation').value.trim() || null,
      description: $('greenhouseDescription').value.trim() || null
    };
    const { error } = await supabaseClient.from('greenhouses').insert(payload);
    if (error) throw error;
    event.target.reset(); setMessage('connectionMessage', 'เพิ่มโรงเรือนสำเร็จ (201 Created)');
    await refreshGreenhouses();
  } catch (error) { setMessage('connectionMessage', error.message, true); }
});
$('deviceForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    requireConnection();
    const payload = { device_name: $('deviceName').value.trim(), device_type: $('deviceType').value, greenhouse_id: Number($('deviceGreenhouse').value) };
    const { error } = await supabaseClient.from('devices').insert(payload);
    if (error) throw error;
    event.target.reset(); setMessage('connectionMessage', 'เพิ่มอุปกรณ์สำเร็จ (201 Created)');
    await refreshDevices();
  } catch (error) { setMessage('connectionMessage', error.message, true); }
});
$('sensorForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    requireConnection();
    const payload = {
      device_id: Number($('sensorDevice').value),
      temperature: Number($('temperature').value),
      humidity: Number($('humidity').value),
      ldr: Number($('ldr').value),
      vr: Number($('vr').value)
    };
    const { error } = await supabaseClient.from('sensor_logs').insert(payload);
    if (error) throw error;
    setMessage('sensorMessage', 'ส่งค่าเซนเซอร์สำเร็จ! (201 Created)');
    await refreshSensors();
  } catch (error) { setMessage('sensorMessage', error.message, true); }
});
$('actuatorForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    requireConnection();
    const payload = {
      device_id: Number($('actuatorDevice').value),
      pump_status: $('pumpStatus').checked,
      led_brightness: Number($('ledBrightness').value)
    };
    const { error } = await supabaseClient.from('actuator_logs').insert(payload);
    if (error) throw error;
    setMessage('actuatorMessage', 'บันทึกคำสั่งควบคุมสำเร็จ! (201 Created)');
    await refreshActuators();
  } catch (error) { setMessage('actuatorMessage', error.message, true); }
});
$('ledBrightness').addEventListener('input', e => $('ledValue').textContent = `${e.target.value}%`);
$('refreshGreenhouses').addEventListener('click', () => safeRefresh(refreshGreenhouses));
$('refreshDevices').addEventListener('click', () => safeRefresh(refreshDevices));
$('refreshSensors').addEventListener('click', () => safeRefresh(refreshSensors));
$('refreshActuators').addEventListener('click', () => safeRefresh(refreshActuators));
async function safeRefresh(fn) {
  try { requireConnection(); await fn(); }
  catch (error) { setMessage('connectionMessage', error.message, true); }
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
