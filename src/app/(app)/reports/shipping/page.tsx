
"use client";

import * as React from "react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useLanguage } from "@/components/language-provider";
import { DatePicker } from "@/components/ui/datepicker";
import { useRealtimeCachedCollection } from "@/hooks/use-realtime-cached-collection";
import type { Order, User, Governorate } from "@/lib/types";
import { Skeleton } from "@/components/ui/skeleton";
import { StaffPerformanceChart } from "../components/staff-performance-chart";
import { Separator } from "@/components/ui/separator";
import { formatCurrency } from "@/lib/utils";
import { subDays } from "date-fns";
import { useUser } from "@/firebase";
import { MapPin } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export default function ShippingReportPage() {
  const { language } = useLanguage();
  const { user } = useUser();
  const isSuperAdmin = user?.email === 'emergency.admin@elezz.com';

  const [fromDate, setFromDate] = React.useState<Date | undefined>(subDays(new Date(), 7));
  const [toDate, setToDate] = React.useState<Date | undefined>(new Date());
  const [selectedGovId, setSelectedGovId] = React.useState<string>("all");
  
  const { data: allOrders, isLoading: isLoadingOrders } = useRealtimeCachedCollection<Order>('orders');
  const { data: governorates } = useRealtimeCachedCollection<Governorate>('governorates');

  React.useEffect(() => {
    if (user && user.governorateId && !isSuperAdmin && user.governorateId !== 'all') {
        setSelectedGovId(user.governorateId);
    }
  }, [user, isSuperAdmin]);

  const filteredOrders = React.useMemo(() => {
    if (!allOrders || !fromDate || !toDate) return [];
    const from = fromDate.getTime();
    const to = toDate.getTime() + (24 * 60 * 60 * 1000);

    return allOrders.filter(order => {
        if (!order.createdAt) return false;
        
        // Governorate Filter
        const orderGov = order.governorateId || "alex";
        if (selectedGovId !== 'all' && orderGov !== selectedGovId) return false;

        const orderDate = new Date(order.createdAt).getTime();
        return orderDate >= from && orderDate <= to;
    });
  }, [allOrders, fromDate, toDate, selectedGovId]);

  const revenueOrders = React.useMemo(() => {
    return filteredOrders.filter(order => order.status !== 'ملغي');
  }, [filteredOrders]);

  const performanceOrders = React.useMemo(() => {
    return filteredOrders.filter(order => order.status === "مكتمل"); 
  }, [filteredOrders]);

  const zoneShippingRevenue = React.useMemo(() => {
    const zoneMap = new Map<string, number>();
    revenueOrders.forEach(order => {
      if (order.zoning && order.shippingCost) {
        zoneMap.set(order.zoning, (zoneMap.get(order.zoning) || 0) + order.shippingCost);
      }
    });
    return Array.from(zoneMap.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [revenueOrders]);

  const totalShippingRevenue = zoneShippingRevenue.reduce((acc, zone) => acc + zone.value, 0);
  const topZonesByRevenueChartData = zoneShippingRevenue.slice(0, 10).map(z => ({ name: z.name, value: z.value }));

  const zonePerformance = React.useMemo(() => {
    const zoneMap = new Map<string, number>();
    performanceOrders.forEach(order => {
      if (order.zoning) {
        zoneMap.set(order.zoning, (zoneMap.get(order.zoning) || 0) + 1);
      }
    });
    return Array.from(zoneMap.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [performanceOrders]);

  const topZonesChartData = zonePerformance.slice(0, 10).map(z => ({ name: z.name, value: z.value }));
  const isLoading = isLoadingOrders;
  const isGovFilterDisabled = !isSuperAdmin;

  if (isLoading) {
    return (
      <div className="space-y-8 p-4 md:p-0">
        <PageHeader title={language === 'ar' ? 'تقرير الشحن' : 'Shipping Report'} />
        <Skeleton className="h-10 w-full max-w-sm" />
        <Skeleton className="h-[400px] w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader title={language === 'ar' ? 'تقرير الشحن' : 'Shipping Report'} />
      
      <div className="flex flex-wrap items-center gap-4">
        {/* Governorate Filter */}
        <div className="w-full sm:w-64">
           <div className="flex items-center gap-2 mb-1">
             <MapPin className="h-4 w-4 text-muted-foreground" />
             <span className="text-xs font-medium">{language === 'ar' ? 'المحافظة' : 'Governorate'}</span>
           </div>
           <Select value={selectedGovId} onValueChange={setSelectedGovId} disabled={isGovFilterDisabled}>
              <SelectTrigger className={isGovFilterDisabled ? "bg-muted/50 opacity-80" : ""}>
                <SelectValue placeholder={language === 'ar' ? 'كل المحافظات' : 'All Governorates'} />
              </SelectTrigger>
              <SelectContent>
                 <SelectItem value="all">{language === 'ar' ? 'كل المحافظات' : 'All Governorates'}</SelectItem>
                 {governorates?.map(gov => (
                   <SelectItem key={gov.id} value={gov.id}>{gov.name}</SelectItem>
                 ))}
              </SelectContent>
           </Select>
        </div>

        <div className="w-full sm:w-auto">
            <div className="mb-1 h-5" />
            <DatePicker date={fromDate} onDateChange={setFromDate} placeholder={language === 'ar' ? 'من تاريخ' : 'From date'} />
        </div>
        <div className="w-full sm:w-auto">
            <div className="mb-1 h-5" />
            <DatePicker date={toDate} onDateChange={setToDate} placeholder={language === 'ar' ? 'إلى تاريخ' : 'To date'} />
        </div>
      </div>

        <Card>
            <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-start">{language === 'ar' ? 'إجمالي إيرادات الشحن' : 'Total Shipping Revenue'}</CardTitle>
            </CardHeader>
            <CardContent className="text-start">
                <div className="text-3xl font-bold">{formatCurrency(totalShippingRevenue, language)}</div>
            </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>{language === 'ar' ? 'أعلى المناطق من حيث إيراد الشحن' : 'Top Zones by Shipping Revenue'}</CardTitle></CardHeader>
          <CardContent><StaffPerformanceChart data={topZonesByRevenueChartData} barLabel={language === 'ar' ? 'الإيراد' : 'Revenue'} formatter={(value) => formatCurrency(value, language)} layout="columns"/></CardContent>
        </Card>

        <Card>
            <CardHeader><CardTitle>{language === 'ar' ? 'ملخص إيرادات الشحن لكل منطقة' : 'Shipping Revenue per Zone Summary'}</CardTitle></CardHeader>
            <CardContent>
            <div className="overflow-x-auto">
                <Table>
                    <TableHeader><TableRow><TableHead className="text-start">{language === 'ar' ? 'المنطقة' : 'Zone'}</TableHead><TableHead className="text-end">{language === 'ar' ? 'إجمالي الإيرادات' : 'Total Revenue'}</TableHead></TableRow></TableHeader>
                    <TableBody>
                    {zoneShippingRevenue.map((row) => (
                        <TableRow key={row.name}><TableCell className="font-medium text-start">{row.name}</TableCell><TableCell className="text-end">{formatCurrency(row.value, language)}</TableCell></TableRow>
                    ))}
                    </TableBody>
                </Table>
            </div>
            </CardContent>
        </Card>
      
      <Separator className="my-8" />

        <Card>
          <CardHeader><CardTitle>{language === 'ar' ? 'أفضل المناطق أداءً (طلبات مكتملة)' : 'Top Performing Zones (Completed)'}</CardTitle></CardHeader>
          <CardContent><StaffPerformanceChart data={topZonesChartData} barLabel={language === 'ar' ? 'الطلبات' : 'Orders'} layout="columns"/></CardContent>
        </Card>
    </div>
  );
}
