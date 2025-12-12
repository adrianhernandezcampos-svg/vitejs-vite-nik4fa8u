import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';

const firebaseConfig = {
  apiKey: 'AIzaSyB70EbsyvgGzxwYvus8fpS0Vnte6k9ijHA',
  authDomain: 'masterrifa-63518.firebaseapp.com',
  projectId: 'masterrifa-63518',
  storageBucket: 'masterrifa-63518.firebasestorage.app',
  messagingSenderId: '929360222214',
  appId: '1:929360222214:web:5d8e949c7d8abdb9fc4b87',
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
