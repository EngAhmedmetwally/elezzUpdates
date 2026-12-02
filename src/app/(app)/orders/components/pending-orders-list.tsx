'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useRealtimeCachedCollection } from '@/hooks/use-realtime-cached-collection';
import type { Order, Governorate } from '@/lib/types';
import { useLanguage } from '@/components/language-provider';
import { Card, CardContent } from '@/components/ui/card';
import { StatusBadge } from '@/components/status-badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useUser } from '@/firebase';
import { MapPin } from 'lucide-react';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";

export function PendingOrdersList() {
  const router = useRouter();
  const { language } = useLanguage();
  const { user } = useUser();
  const { data: allOrders, isLoading: isLoadingOrders } = useRealtimeCachedCollection<Order>('orders');
  const { data: governorates } = useRealtimeCachedCollection<Governorate>('governorates');

  const isSuperAdmin = user?.email === 'emergency.admin@elezz.com';

  // Filter pending orders by status and branch visibility
  const pendingOrders = React.useMemo(() => {
    if (!allOrders || !user) return [];
    
    let filtered = allOrders.filter(order => order.status === 'تم التسجيل' || order.status === 'قيد التجهيز');
    
    // Regular staff should only see pending orders of their assigned branch
    if (!isSuperAdmin && user.governorateId && user.governorateId !== 'all') {
        filtered = filtered.filter(order => (order.governorateId || 'alex') === user.governorateId);
    }

    return filtered.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()); // oldest first
  }, [allOrders, user, isSuperAdmin]);

  const carouselOptions = React.useMemo(() => ({
    align: "start" as const,
    dragFree: true,
    containScroll: "trimSnaps" as const,
  }), []);

  if (isLoadingOrders) {
    return (
      <div className="w-full overflow-hidden mb-8 print-hidden">
        <div className="flex gap-4 pb-4">
          {[...Array(5)].map((_, i) => (
            <Skeleton key={i} className="h-28 w-48 shrink-0" />
          ))}
        </div>
      </div>
    );
  }

  if (pendingOrders.length === 0) {
    return null;
  }

  return (
    <Card className="mb-8 print-hidden bg-muted/20 border-dashed border-2">
      <CardContent className="p-4">
        <h3 className="mb-4 text-lg font-black flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-orange-500 animate-pulse" />
            {language === 'ar' ? 'طلبات بانتظار التجهيز' : 'Orders Awaiting Processing'}
        </h3>
        <Carousel
            opts={carouselOptions}
            className="w-full"
        >
            <CarouselContent>
                {pendingOrders.map(order => {
                    const gov = governorates?.find(g => g.id === (order.governorateId || "alex"));
                    return (
                        <CarouselItem key={order.id} className="basis-[85%] sm:basis-1/3 lg:basis-1/5">
                            <div className="p-1">
                                <Card 
                                    className="cursor-pointer hover:border-primary transition-all shadow-md active:scale-95 border-2"
                                    onClick={() => router.push(`/orders/${order.id}`)}
                                >
                                    <CardContent className="p-3 flex flex-col gap-2 text-sm">
                                        <div className="flex justify-between items-start gap-1">
                                            <div className="font-black text-lg">#{order.id}</div>
                                            <div className="flex items-center gap-1 text-[10px] font-black text-orange-600 bg-orange-50 px-1.5 py-0.5 rounded border border-orange-100 shrink-0">
                                                <MapPin className="h-3 w-3" />
                                                {gov?.name || order.governorateId || 'Alex'}
                                            </div>
                                        </div>
                                        <div className="flex flex-col gap-1.5">
                                            <StatusBadge status={order.status} className="w-fit text-[10px]" />
                                            <p className="font-bold text-slate-900 dark:text-slate-100 truncate">{order.customerName}</p>
                                            <p className="text-muted-foreground truncate text-[11px] italic">{order.moderatorName}</p>
                                        </div>
                                    </CardContent>
                                </Card>
                            </div>
                        </CarouselItem>
                    );
                })}
            </CarouselContent>
            <CarouselPrevious className="hidden md:flex -left-4" />
            <CarouselNext className="hidden md:flex -right-4" />
        </Carousel>
      </CardContent>
    </Card>
  );
}
