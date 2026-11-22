
'use client';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useDatabase } from '@/firebase';
import { ref, onChildAdded, onChildChanged, onChildRemoved, off, Query as RTDBQuery, DatabaseReference } from 'firebase/database';
import { idbGetAll, idbPut, idbDelete, idbBulkPut } from '@/lib/db';
import type { Order } from '@/lib/types';
import { syncEvents } from '@/lib/sync-events';

/**
 * Robust processing for a single order snapshot.
 */
const processSingleOrder = (key: string, item: any): Order | null => {
    if (!item || typeof item !== 'object') return null;
    
    // If it's a flat order
    if (item.createdAt && item.customerName) {
        return { ...item, id: key, path: `orders/${key}` };
    }
    
    // Note: Child listeners on a nested structure (year/month/day) 
    // will return the Year object as a child, which isn't efficient.
    // This hook works best with FLAT structures.
    return null;
};

/**
 * Optimized hook to sync RTDB collections using granular child listeners.
 * DRAMATICALLY reduces bandwidth by only downloading changed records.
 */
export function useRealtimeCachedCollection<T>(
    collectionName: string,
    memoizedQuery?: (RTDBQuery | DatabaseReference) & {__memo?: boolean} | null
) {
    const [data, setData] = useState<T[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const database = useDatabase();
    
    // Keep a ref to the latest data to avoid closure issues in listeners
    const dataRef = useRef<T[]>([]);

    const updateStateFromIDB = useCallback(async () => {
        try {
            const cachedData = await idbGetAll<T>(collectionName);
            if (collectionName === 'orders') {
                cachedData.sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
            }
            dataRef.current = cachedData;
            setData(cachedData);
        } catch (error) {
            console.error(`IDB Error:`, error);
        } finally {
            setIsLoading(false);
        }
    }, [collectionName]);

    useEffect(() => {
        if (memoizedQuery === null) return;
        
        updateStateFromIDB();

        if (!database) {
            setIsLoading(false);
            return;
        }

        let isMounted = true;
        const targetRef = memoizedQuery || ref(database, collectionName);

        // Optimization: Stop listening when tab is hidden to save data
        const handleVisibilityChange = () => {
            if (document.hidden) {
                // We could detach here and re-attach on visible, 
                // but RTDB handles this somewhat. For max savings:
                // off(targetRef);
            }
        };
        document.addEventListener("visibilitychange", handleVisibilityChange);

        // 1. Child Added (Fires for existing items too)
        const addedListener = onChildAdded(targetRef, async (snapshot) => {
            if (!isMounted) return;
            const key = snapshot.key as string;
            const val = snapshot.val();
            
            let item: any = null;
            if (collectionName === 'orders') {
                item = processSingleOrder(key, val);
            } else {
                item = { ...val, id: key };
            }

            if (item) {
                await idbPut(collectionName, item);
                // Trigger local update
                syncEvents.emit('synced', collectionName);
                if (isMounted) updateStateFromIDB();
            }
        });

        // 2. Child Changed (The BIG data saver: only downloads 1 item)
        const changedListener = onChildChanged(targetRef, async (snapshot) => {
            if (!isMounted) return;
            const key = snapshot.key as string;
            const val = snapshot.val();
            
            let item: any = null;
            if (collectionName === 'orders') {
                item = processSingleOrder(key, val);
            } else {
                item = { ...val, id: key };
            }

            if (item) {
                await idbPut(collectionName, item);
                syncEvents.emit('synced', collectionName);
                if (isMounted) updateStateFromIDB();
            }
        });

        // 3. Child Removed
        const removedListener = onChildRemoved(targetRef, async (snapshot) => {
            if (!isMounted) return;
            const key = snapshot.key as string;
            await idbDelete(collectionName, key);
            syncEvents.emit('synced', collectionName);
            if (isMounted) updateStateFromIDB();
        });

        return () => {
            isMounted = false;
            document.removeEventListener("visibilitychange", handleVisibilityChange);
            off(targetRef, 'child_added', addedListener);
            off(targetRef, 'child_changed', changedListener);
            off(targetRef, 'child_removed', removedListener);
        };
    }, [database, collectionName, memoizedQuery, updateStateFromIDB]);

    return { data, isLoading };
}
