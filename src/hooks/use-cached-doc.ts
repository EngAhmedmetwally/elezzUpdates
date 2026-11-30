
'use client';
import { useState, useEffect, useCallback } from 'react';
import { idbGet } from '@/lib/db';
import { syncEvents } from '@/lib/sync-events';

/**
 * هوك لجلب وثيقة واحدة من التخزين المحلي مع ميزة التحديث الصامت.
 * تم تحسينه لمنع الوميض (flickering) تماماً.
 */
export function useCachedDoc<T>(collectionName: string, docId: string | null | undefined) {
    const [data, setData] = useState<T | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    const fetchData = useCallback(async (isSilent = false) => {
        if (!docId) {
            setData(null);
            setIsLoading(false);
            return;
        }
        
        // لا نظهر حالة التحميل إذا كانت البيانات موجودة بالفعل (تحديث صامت)
        if (!isSilent && !data) {
            setIsLoading(true);
        }

        try {
            const cachedData = await idbGet<T>(collectionName, docId);
            if (cachedData) {
                setData(cachedData);
            }
        } catch (error) {
            console.error(`Error fetching ${docId} from ${collectionName}:`, error);
        } finally {
            setIsLoading(false);
        }
    }, [collectionName, docId, data]);

    useEffect(() => {
        fetchData();

        let syncTimeout: NodeJS.Timeout;
        const onSync = (syncedCollection: string) => {
            if (syncedCollection === collectionName || syncedCollection === 'all') {
                clearTimeout(syncTimeout);
                syncTimeout = setTimeout(() => {
                    fetchData(true); // تحديث صامت
                }, 300);
            }
        };
        
        syncEvents.on('synced', onSync);

        return () => {
            syncEvents.off('synced', onSync);
            clearTimeout(syncTimeout);
        };
    }, [collectionName, fetchData]);

    return { data, isLoading, refetch: () => fetchData(false) };
}
