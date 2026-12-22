import { initializeApp } from "firebase/app";
import { getAuth, connectAuthEmulator } from "firebase/auth";
import { getFirestore, connectFirestoreEmulator } from "firebase/firestore";

const env = import.meta.env;

const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
};

const useEmulators = env.VITE_USE_EMULATORS === "true";

if (!useEmulators && (!firebaseConfig.appId || /YOUR|APP_ID/.test(firebaseConfig.appId))) {
  throw new Error("Firebase appId is missing or still a placeholder. Copy web/.env.example to web/.env.local.");
}

const app = initializeApp(
  useEmulators ? { ...firebaseConfig, apiKey: firebaseConfig.apiKey || "demo-key", projectId: "demo-egy-stem" } : firebaseConfig
);

export const auth = getAuth(app);
export const db = getFirestore(app);

if (useEmulators) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
}

// The free AI Worker (worker/). Empty = the assistant answers from the course notes only.
export const AI_URL = (env.VITE_AI_URL || "").replace(/\/$/, "");
// Encrypted video (optional, needs a key server: see docs/deploy.md).
export const VIDEO_BASE = env.VITE_VIDEO_BASE_URL || "";
export const KEY_ENDPOINT = useEmulators
  ? "http://127.0.0.1:5001/demo-egy-stem/us-central1/getKey"
  : env.VITE_KEY_ENDPOINT || "";
