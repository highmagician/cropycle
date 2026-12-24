/**
 * Cropycle Firebase Configuration (Spark Free Plan)
 *
 * วิธีตั้งค่า (ทำครั้งเดียว ~2 นาที):
 * 1. ไปที่ https://console.firebase.google.com → Create a project (ฟรี ไม่ต้องผูกบัตร)
 * 2. เปิด Authentication → Sign-in method → เปิด Google Sign-In
 *    และไปที่ Authentication → Settings → Authorized domains → เพิ่ม `highmagician.github.io`
 * 3. เปิด Firestore Database → Create database (Standard, เลือก asia-southeast1 สิงคโปร์)
 *    แล้วคัดลอกกฎจากไฟล์ `firestore.rules` ไปวางในแท็บ Rules → Publish
 * 4. ไปที่ Project Settings → Your apps → Add Web App (</>) → นำค่า firebaseConfig มาวางด้านล่างนี้
 */
window.CROPYCLE_FIREBASE_CONFIG = {
  apiKey: "",
  authDomain: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: ""
};
