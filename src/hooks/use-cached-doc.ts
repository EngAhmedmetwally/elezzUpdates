'use client';
import { useState, useEffect, useCallback } from 'react';
import { idbGet } from '@/lib/db';
import { syncEvents } from '@/lib/sync-events';

/**
 * هوك لجلب وثيقة واحدة من التخزين المحلي مع ميزة التحديث الصامت.
 * تم تعديله لمنع الوميض (flickering) أثناء التحديثات الخلفية.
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
        
        // لا نظهر حالة التحميل إذا كانت البيانات موجودة بالفعل ونقوم فقط بتحديثها (تحديث صامت)
        if (!isSilent) {
            setIsLoading(true);
        }

        try {
            const cachedData = await idbGet<T>(collectionName, docId);
            setData(cachedData || null);
        } catch (error) {
            console.error(`Error fetching ${docId} from ${collectionName} in IndexedDB:`, error);
        } finally {
            setIsLoading(false);
        }
    }, [collectionName, docId]);

    useEffect(() => {
        fetchData();

        // مستمع للتحديثات القادمة من الخلفية
        let syncTimeout: NodeJS.Timeout;
        const onSync = (syncedCollection: string) => {
            if (syncedCollection === collectionName || syncedCollection === 'all') {
                // تجميع التحديثات لمنع التحميل المتكرر
                clearTimeout(syncTimeout);
                syncTimeout = setTimeout(() => {
                    fetchData(true); // تحديث صامت بدون إظهار الـ Skeleton
                }, 200);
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
