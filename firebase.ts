
// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import { getFunctions } from "firebase/functions";

// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyDbcmZrSZrdKPhHUXXj0j2DshrzbWZM_QE",
  authDomain: "continuous-assess-672266-650e7.firebaseapp.com",
  projectId: "continuous-assess-672266-650e7",
  storageBucket: "continuous-assess-672266-650e7.firebasestorage.app",
  messagingSenderId: "671923791802",
  appId: "1:671923791802:web:109667be1e6dbd78ad9f83"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);
const functions = getFunctions(app);

export { app, db, auth, functions };
