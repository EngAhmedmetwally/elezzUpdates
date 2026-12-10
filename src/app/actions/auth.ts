
'use server';

import { initializeApp, getApps, getApp } from 'firebase/app';
import { getDatabase, ref, query, orderByChild, equalTo, get } from 'firebase/database';
import { firebaseConfig } from '@/firebase/config';
import type { User } from '@/lib/types';

// These credentials only exist on the server and are never shipped to the browser
const EMERGENCY_ADMIN_USER = 'admin';
const EMERGENCY_ADMIN_PASS = 'admin304050';

/**
 * Server Action to authenticate users securely.
 * This prevents hardcoded credentials from being visible in the client JS bundle
 * and stops the password field from being sent to the client network tab.
 */
export async function authenticate(username: string, password: string): Promise<{ success: boolean; user?: User; error?: string }> {
  // 1. Emergency Admin Check (Server-side only)
  if (username.toLowerCase() === EMERGENCY_ADMIN_USER && password === EMERGENCY_ADMIN_PASS) {
    return {
      success: true,
      user: {
        id: 'emergency-admin',
        username: 'admin',
        name: 'Emergency Admin',
        email: 'emergency.admin@elezz.com',
        role: 'Admin',
        governorateId: 'all',
        avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=admin`,
        status: 'نشط',
        createdAt: new Date().toISOString(),
        orderVisibility: 'all'
      }
    };
  }

  // 2. Database User Lookup
  try {
    // Initialize server-side app instance
    const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
    const db = getDatabase(app);
    
    const usersRef = ref(db, 'users');
    const userQuery = query(usersRef, orderByChild('username'), equalTo(username));
    const snapshot = await get(userQuery);

    if (snapshot.exists()) {
      const usersData = snapshot.val();
      // RTDB query returns an object where keys are IDs
      const userId = Object.keys(usersData)[0];
      const userFromDb = usersData[userId];

      // Compare password on server
      if (userFromDb.password === password) {
        if (userFromDb.status === 'معطل') {
          return { success: false, error: 'ACCOUNT_DISABLED' };
        }
        
        // CRITICAL: Strip the password field before sending the user object to the client
        const { password: _, ...userSafe } = userFromDb;
        return { success: true, user: userSafe as User };
      } else {
        return { success: false, error: 'INVALID_CREDENTIALS' };
      }
    } else {
      return { success: false, error: 'USER_NOT_FOUND' };
    }
  } catch (error) {
    // Return generic error to avoid exposing DB internals
    return { success: false, error: 'SYSTEM_ERROR' };
  }
}
