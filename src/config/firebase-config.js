import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getDatabase } from "firebase/database";
import dotenv from 'dotenv';
dotenv.config();

// FireStore 
const firebaseConfig = {
  apiKey          : process.env.WEBCHAT_FB_API_KEY,
  authDomain      : process.env.WEBCHAT_DOMAIN,
  projectId       : process.env.WEBCHAT_PROJECT_ID,
  storageBucket   : process.env.WEBCHAT_STORAGE_BUCKET,
  messagingSenderId: process.env.WEBCHAT_SENDER_ID,
  appId           : process.env.WEBCHAT_APP_ID,
  measurementId   : process.env.WEBCHAT_MEASUREMENT_ID
};

// ESP32 Realtime Database 
const esp32Config = {
  apiKey          : process.env.ESP32_FB_API_KEY,
  authDomain      : process.env.ESP32_DOMAIN,
  projectId       : process.env.ESP32_PROJECT_ID,
  storageBucket   : process.env.ESP32_STORAGE_BUCKET,
  messagingSenderId: process.env.ESP32_SENDER_ID,
  appId           : process.env.ESP32_APP_ID,
  databaseURL     : process.env.ESP32_DATABASE_URL  
};

// Initialize Firebase
const app = initializeApp(firebaseConfig, 'webchat');
const esp32App = initializeApp(esp32Config, 'esp32');

// Initialize Cloud Firestore and get a reference to the service
export const db = getFirestore(app);
export const realtimeDB = getDatabase(esp32App);

