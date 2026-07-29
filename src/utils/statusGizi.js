/**
 * Kalkulasi Status Gizi Balita (WHO 2006 Z-Score simplified)
 * dan Status Tensi Darah (JNC 7)
 */

const BB_U_L = {
   0:{m:3.3,s:0.40},  3:{m:6.0,s:0.60},  6:{m:7.9,s:0.75},
   9:{m:9.2,s:0.85}, 12:{m:9.6,s:0.95}, 18:{m:10.9,s:1.05},
  24:{m:12.2,s:1.15}, 36:{m:14.3,s:1.35}, 48:{m:16.3,s:1.55}, 60:{m:18.3,s:1.75},
};
const BB_U_P = {
   0:{m:3.2,s:0.38},  3:{m:5.5,s:0.55},  6:{m:7.3,s:0.68},
   9:{m:8.5,s:0.80}, 12:{m:8.9,s:0.88}, 18:{m:10.2,s:0.98},
  24:{m:11.5,s:1.08}, 36:{m:13.9,s:1.28}, 48:{m:15.9,s:1.48}, 60:{m:17.9,s:1.68},
};
const TB_U_L = { 0:49.9, 3:61.4, 6:67.6, 9:72.3, 12:75.7, 18:82.3, 24:87.8, 36:96.1, 48:103.3, 60:110.0 };
const TB_U_P = { 0:49.1, 3:59.8, 6:65.7, 9:70.1, 12:74.0, 18:80.7, 24:86.4, 36:95.1, 48:102.7, 60:109.4 };

function hitungUmurBulan(tanggalLahir) {
  const lahir = new Date(tanggalLahir);
  const now = new Date();
  return (now.getFullYear() - lahir.getFullYear()) * 12 + (now.getMonth() - lahir.getMonth());
}

function interpolasiRef(tabel, umur) {
  const keys = Object.keys(tabel).map(Number).sort((a, b) => a - b);
  if (umur <= keys[0]) return tabel[keys[0]];
  if (umur >= keys[keys.length - 1]) return tabel[keys[keys.length - 1]];
  let lo = keys[0], hi = keys[1];
  for (let i = 0; i < keys.length - 1; i++) {
    if (umur >= keys[i] && umur <= keys[i + 1]) { lo = keys[i]; hi = keys[i + 1]; break; }
  }
  const r = (umur - lo) / (hi - lo);
  const vLo = tabel[lo], vHi = tabel[hi];
  if (typeof vLo === 'object') {
    return { m: vLo.m + r * (vHi.m - vLo.m), s: vLo.s + r * (vHi.s - vLo.s) };
  }
  return vLo + r * (vHi - vLo);
}

function hitungStatusGizi(tanggalLahir, jenisKelamin, beratBadan, tinggiBadan) {
  const umur = hitungUmurBulan(tanggalLahir);
  const refBB = interpolasiRef(jenisKelamin === 'L' ? BB_U_L : BB_U_P, umur);
  const refTB = interpolasiRef(jenisKelamin === 'L' ? TB_U_L : TB_U_P, umur);
  const zBBU = (beratBadan - refBB.m) / refBB.s;
  const zTBU = tinggiBadan ? ((tinggiBadan - refTB) / 2.5) : null;
  let statusGizi = 'normal';
  if (zBBU < -3) statusGizi = 'gizi-buruk';
  else if (zBBU < -2) statusGizi = 'underweight';
  else if (zBBU > 2) statusGizi = 'overweight';
  else if (zTBU !== null && zTBU < -2) statusGizi = 'stunting';
  const labels = { normal:'Normal', stunting:'Stunting', underweight:'Berat Kurang', overweight:'Berat Lebih', 'gizi-buruk':'Gizi Buruk' };
  return { umurBulan: umur, zScoreBBU: parseFloat(zBBU.toFixed(2)), zScoreTBU: zTBU ? parseFloat(zTBU.toFixed(2)) : null, statusGizi, labelStatus: labels[statusGizi] };
}

function hitungStatusTensi(sistol, diastol) {
  let statusTensi, label;
  if (sistol < 120 && diastol < 80)        { statusTensi = 'normal';          label = 'Normal'; }
  else if (sistol < 140 && diastol < 90)   { statusTensi = 'pra-hipertensi';  label = 'Pra-Hipertensi'; }
  else if (sistol < 160 && diastol < 100)  { statusTensi = 'hipertensi-1';    label = 'Hipertensi Tingkat 1'; }
  else                                      { statusTensi = 'hipertensi-2';    label = 'Hipertensi Tingkat 2'; }
  return { statusTensi, label };
}

/**
 * Status Gizi Dewasa/Lansia — dihitung dari IMT (Indeks Massa Tubuh),
 * BUKAN dari z-score WHO seperti balita (yang mengacu ke kurva
 * pertumbuhan anak berdasarkan umur). Kategori mengikuti ambang batas
 * IMT Kemenkes RI untuk orang dewasa:
 *   < 17.0        : Kurus tingkat berat (kekurangan BB berat)
 *   17.0 - 18.4   : Kurus tingkat ringan (kekurangan BB ringan)
 *   18.5 - 25.0   : Normal
 *   25.1 - 27.0   : Gemuk tingkat ringan (kelebihan BB ringan)
 *   > 27.0        : Gemuk tingkat berat / obesitas
 */
function hitungIMT(beratBadanKg, tinggiBadanCm) {
  const tinggiM = tinggiBadanCm / 100;
  return beratBadanKg / (tinggiM * tinggiM);
}

function hitungStatusGiziDewasa(beratBadanKg, tinggiBadanCm) {
  const imt = hitungIMT(beratBadanKg, tinggiBadanCm);
  let statusGizi, label;
  if (imt < 17.0)       { statusGizi = 'kurus-berat';  label = 'Kurus (Kekurangan BB Tingkat Berat)'; }
  else if (imt < 18.5)  { statusGizi = 'kurus-ringan'; label = 'Kurus (Kekurangan BB Tingkat Ringan)'; }
  else if (imt <= 25.0) { statusGizi = 'normal';       label = 'Normal'; }
  else if (imt <= 27.0) { statusGizi = 'gemuk-ringan'; label = 'Gemuk (Kelebihan BB Tingkat Ringan)'; }
  else                  { statusGizi = 'gemuk-berat';  label = 'Gemuk (Kelebihan BB Tingkat Berat/Obesitas)'; }
  return { imt: parseFloat(imt.toFixed(1)), statusGizi, labelStatus: label };
}

module.exports = { hitungStatusGizi, hitungStatusTensi, hitungStatusGiziDewasa, hitungIMT, hitungUmurBulan };
