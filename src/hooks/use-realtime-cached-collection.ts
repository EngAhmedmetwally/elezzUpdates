
'use client';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useDatabase } from '@/firebase';
import { ref, onChildAdded, onChildChanged, onChildRemoved, off, Query as RTDBQuery, DatabaseReference } from 'firebase/database';
import { idbGetAll, idbPut, idbDelete, idbBulkPut } from '@/lib/db';
import type { Order } from '@/lib/types';
import { syncEvents } from '@/lib/sync-events';

const processSingleOrder = (key: string, item: any): Order | null => {
    if (!item || typeof item !== 'object') return null;
    if (item.createdAt && item.customerName) {
        return { 
            ...item, 
            id: item.id || key, 
            path: `orders/${key}` 
        };
    }
    return null;
};

export function useRealtimeCachedCollection<T>(
    collectionName: string,
    memoizedQuery?: (RTDBQuery | DatabaseReference) & {__memo?: boolean} | null
) {
    const [data, setData] = useState<T[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const database = useDatabase();
    const updateTimeoutRef = useRef<NodeJS.Timeout | null>(null);

    const updateStateFromIDB = useCallback(async () => {
        // Debounce state updates to prevent rapid re-renders during initial large syncs
        if (updateTimeoutRef.current) clearTimeout(updateTimeoutRef.current);
        
        updateTimeoutRef.current = setTimeout(async () => {
            try {
                const cachedData = await idbGetAll<T>(collectionName);
                if (collectionName === 'orders') {
                    cachedData.sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
                }
                setData(cachedData);
            } catch (error) {
                console.error(`IDB Error:`, error);
            } finally {
                setIsLoading(false);
            }
        }, 150); // Small buffer to batch updates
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

        const addedListener = onChildAdded(targetRef, async (snapshot) => {
            if (!isMounted) return;
            const key = snapshot.key as string;
            const val = snapshot.val();
            
            let item: any = (collectionName === 'orders') ? processSingleOrder(key, val) : { ...val, id: key };

            if (item) {
                await idbPut(collectionName, item);
                syncEvents.emit('synced', collectionName);
                updateStateFromIDB();
            }
        });

        const changedListener = onChildChanged(targetRef, async (snapshot) => {
            if (!isMounted) return;
            const key = snapshot.key as string;
            const val = snapshot.val();
            
            let item: any = (collectionName === 'orders') ? processSingleOrder(key, val) : { ...val, id: key };

            if (item) {
                await idbPut(collectionName, item);
                syncEvents.emit('synced', collectionName);
                updateStateFromIDB();
            }
        });

        const removedListener = onChildRemoved(targetRef, async (snapshot) => {
            if (!isMounted) return;
            const key = snapshot.key as string;
            await idbDelete(collectionName, key);
            syncEvents.emit('synced', collectionName);
            updateStateFromIDB();
        });

        return () => {
            isMounted = false;
            if (updateTimeoutRef.current) clearTimeout(updateTimeoutRef.current);
            off(targetRef, 'child_added', addedListener);
            off(targetRef, 'child_changed', changedListener);
            off(targetRef, 'child_removed', removedListener);
        };
    }, [database, collectionName, memoizedQuery, updateStateFromIDB]);

    return { data, isLoading };
}
