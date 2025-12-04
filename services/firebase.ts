
import { initializeApp, getApps, getApp, FirebaseApp } from "firebase/app";
import { getFirestore, collection, addDoc, query, orderBy, limit, getDocs, Timestamp, Firestore } from "firebase/firestore";
import { LeaderboardEntry, CharacterType } from "../types";

const LEADERBOARD_COLLECTION = "leaderboard";
const LOCAL_STORAGE_KEY = "puzzle_jump_leaderboard";

// Singleton instance holders
let dbInstance: Firestore | null = null;
let initPromise: Promise<Firestore | null> | null = null;

/**
 * Asynchronously loads the Firebase configuration from /firebase.json
 * and initializes the Firestore instance.
 */
const loadFirebase = async (): Promise<Firestore | null> => {
  // Return existing instance if available
  if (dbInstance) return dbInstance;
  // Return pending promise if initialization is in progress
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const response = await fetch('/firebase.json');
      if (!response.ok) {
        throw new Error(`Failed to load firebase config: ${response.statusText}`);
      }

      const config = await response.json();
      
      // Basic validation
      if (!config.apiKey || !config.projectId || config.apiKey === "YOUR_API_KEY_HERE") {
        console.warn("Firebase config is invalid or default placeholder. Using LocalStorage.");
        return null;
      }

      let app: FirebaseApp;
      if (getApps().length === 0) {
        app = initializeApp(config);
      } else {
        app = getApp();
      }

      dbInstance = getFirestore(app);
      console.log("Firebase initialized successfully via firebase.json");
      return dbInstance;
    } catch (e) {
      console.warn("Firebase initialization failed (Offline Mode):", e);
      return null;
    }
  })();

  return initPromise;
};

/**
 * Checks if Firebase is currently connected and ready.
 * Note: This triggers initialization if it hasn't happened yet.
 */
export const checkOnlineStatus = async (): Promise<boolean> => {
  const db = await loadFirebase();
  return db !== null;
};

export const saveScoreToFirestore = async (entry: Omit<LeaderboardEntry, 'timestamp'>): Promise<void> => {
  const db = await loadFirebase();

  // If Firebase is available, use it
  if (db) {
    try {
      await addDoc(collection(db, LEADERBOARD_COLLECTION), {
        ...entry,
        timestamp: Timestamp.now()
      });
      return;
    } catch (e) {
      console.error("Error adding document to Firestore: ", e);
    }
  } 
  
  // Fallback: Local Storage
  try {
    const existing = localStorage.getItem(LOCAL_STORAGE_KEY);
    let data: LeaderboardEntry[] = existing ? JSON.parse(existing) : [];
    
    const newEntry: LeaderboardEntry = {
      ...entry,
      timestamp: Date.now()
    };
    
    data.push(newEntry);
    // Sort desc
    data.sort((a, b) => b.score - a.score);
    // Keep top 20
    data = data.slice(0, 20);
    
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
  } catch (e) {
    console.error("Local storage save failed:", e);
  }
};

export const getLeaderboardFromFirestore = async (limitCount: number = 20): Promise<LeaderboardEntry[]> => {
  const db = await loadFirebase();

  // If Firebase is available, use it
  if (db) {
    try {
      const q = query(
        collection(db, LEADERBOARD_COLLECTION),
        orderBy("score", "desc"),
        limit(limitCount)
      );

      const querySnapshot = await getDocs(q);
      const leaderboard: LeaderboardEntry[] = [];
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        leaderboard.push({
          name: data.name,
          score: data.score,
          character: data.character as CharacterType,
          timestamp: data.timestamp?.toMillis() || Date.now()
        });
      });
      return leaderboard;
    } catch (e) {
      console.error("Error getting documents from Firestore: ", e);
    }
  }

  // Fallback: Local Storage
  try {
    const existing = localStorage.getItem(LOCAL_STORAGE_KEY);
    return existing ? JSON.parse(existing) : [];
  } catch (e) {
    console.error("Local storage read failed:", e);
    return [];
  }
};
