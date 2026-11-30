'use client';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useDatabase } from '@/firebase';
import { ref, onChildAdded, onChildChanged, onChildRemoved, off, Query as RTDBQuery, DatabaseReference } from 'firebase/database';
import { idbGetAll, idbPut, idbDelete } from '@/lib/db';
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

/**
 * هوك لمزامنة مجموعة بيانات بالكامل مع التخزين المحلي والواجهة.
 * تم تحسينه بتجميع التنبيهات (Debouncing) لمنع الوميض والتحميل الزائد.
 */
export function useRealtimeCachedCollection<T>(
    collectionName: string,
    memoizedQuery?: (RTDBQuery | DatabaseReference) & {__memo?: boolean} | null
) {
    const [data, setData] = useState<T[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const database = useDatabase();
    
    const updateTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    const syncEmitTimeoutRef = useRef<NodeJS.Timeout | null>(null);

    const debouncedSyncEmit = useCallback(() => {
        if (syncEmitTimeoutRef.current) clearTimeout(syncEmitTimeoutRef.current);
        syncEmitTimeoutRef.current = setTimeout(() => {
            syncEvents.emit('synced', collectionName);
        }, 300); // إرسال تنبيه واحد كل 300 مللي ثانية كحد أقصى
    }, [collectionName]);

    const updateStateFromIDB = useCallback(async () => {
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
        }, 200);
    }, [collectionName]);

    useEffect(() => {
        if (memoizedQuery === null) {
            setIsLoading(false);
            return;
        }
        
        updateStateFromIDB();

        if (!database) {
            setIsLoading(false);
            return;
        }

        let isMounted = true;
        const targetRef = memoizedQuery || ref(database, collectionName);

        const handleUpdate = async (snapshot: any, isDelete = false) => {
            if (!isMounted) return;
            const key = snapshot.key as string;
            
            if (isDelete) {
                await idbDelete(collectionName, key);
            } else {
                const val = snapshot.val();
                let item: any = (collectionName === 'orders') ? processSingleOrder(key, val) : { ...val, id: key };
                if (item) await idbPut(collectionName, item);
            }

            debouncedSyncEmit();
            updateStateFromIDB();
        };

        const addedListener = onChildAdded(targetRef, (snap) => handleUpdate(snap));
        const changedListener = onChildChanged(targetRef, (snap) => handleUpdate(snap));
        const removedListener = onChildRemoved(targetRef, (snap) => handleUpdate(snap, true));

        return () => {
            isMounted = false;
            if (updateTimeoutRef.current) clearTimeout(updateTimeoutRef.current);
            if (syncEmitTimeoutRef.current) clearTimeout(syncEmitTimeoutRef.current);
            off(targetRef, 'child_added', addedListener);
            off(targetRef, 'child_changed', changedListener);
            off(targetRef, 'child_removed', removedListener);
        };
    }, [database, collectionName, memoizedQuery, updateStateFromIDB, debouncedSyncEmit]);

    return { data, isLoading };
}
