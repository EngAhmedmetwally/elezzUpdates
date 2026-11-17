
"use client";

import * as React from "react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useLanguage } from "@/components/language-provider";
import { DatePicker } from "@/components/ui/datepicker";
import { useRealtimeCachedCollection } from "@/hooks/use-realtime-cached-collection";
import type { Order, Governorate } from "@/lib/types";
import { Skeleton } from "@/components/ui/skeleton";
import { StaffPerformanceChart } from "../components/staff-performance-chart";
import { format, subDays } from "date-fns";
import { useUser } from "@/firebase";
import { MapPin } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type PreparationTimeData = {
  date: string;
  avgTimeInMinutes: number;
  orderCount: number;
};

function formatDuration(minutes: number, lang: 'ar' | 'en') {
    if (minutes < 1) return lang === 'ar' ? 'أقل من دقيقة' : '< 1 minute';
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = Math.round(minutes % 60);
    
    let result = '';
    if (hours > 0) {
        result += `${hours} ${lang === 'ar' ? (hours === 1 ? 'ساعة' : 'ساعات') : `hour${hours > 1 ? 's' : ''}`}`;
    }
    if (remainingMinutes > 0) {
        if (result) result += ` ${lang === 'ar' ? 'و' : 'and'} `;
        result += `${remainingMinutes} ${lang === 'ar' ? 'دقيقة' : `minute${remainingMinutes > 1 ? 's' : ''}`}`;
    }
    return result;
}

export default function PreparationTimeReportPage() {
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

  const preparationTimeData: PreparationTimeData[] = React.useMemo(() => {
    if (!allOrders || !fromDate || !toDate) return [];
    
    const from = fromDate.getTime();
    const to = toDate.getTime() + (24 * 60 * 60 * 1000);

    const dailyDurations: Map<string, number[]> = new Map();

    allOrders.forEach(order => {
        // Governorate Filter
        const orderGov = order.governorateId || "alex";
        if (selectedGovId !== 'all' && orderGov !== selectedGovId) return;

        if (!order.statusHistory) return;

        const historyArray = Object.values(order.statusHistory)
            .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
        
        const processing = historyArray.find(h => h.status === 'قيد التجهيز');
        const shipped = historyArray.find(h => h.status === 'تم الشحن');

        if (processing && shipped) {
            const processingDate = new Date(processing.createdAt);
            const processingTime = processingDate.getTime();
            
            if (processingTime < from || processingTime > to) return;
            
            const shippedDate = new Date(shipped.createdAt);
            
            if (shippedDate >= processingDate) {
                const durationInMs = shippedDate.getTime() - processingDate.getTime();
                const durationInMinutes = durationInMs / (1000 * 60);
                const dateStr = format(processingDate, 'yyyy-MM-dd');
                
                if (!dailyDurations.has(dateStr)) {
                    dailyDurations.set(dateStr, []);
                }
                dailyDurations.get(dateStr)!.push(durationInMinutes);
            }
        }
    });

    return Array.from(dailyDurations.entries()).map(([date, durations]) => {
        const sum = durations.reduce((a, b) => a + b, 0);
        const avg = sum / durations.length;
        return {
            date,
            avgTimeInMinutes: avg,
            orderCount: durations.length,
        };
    }).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [allOrders, fromDate, toDate, selectedGovId]);

  const chartData = preparationTimeData.map(d => ({ 
    name: format(new Date(d.date), "MMM d"), 
    value: d.avgTimeInMinutes 
  })).reverse();

  const isGovFilterDisabled = !isSuperAdmin;

  if (isLoadingOrders) {
    return (
      <div className="space-y-8 p-4 md:p-0">
        <PageHeader title={language === 'ar' ? 'تقرير متوسط وقت التجهيز' : 'Average Preparation Time Report'} />
        <Skeleton className="h-10 w-full max-w-sm" />
        <Skeleton className="h-[400px] w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader title={language === 'ar' ? 'تقرير متوسط وقت التجهيز' : 'Average Preparation Time Report'} />
      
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
        <CardHeader>
          <CardTitle>{language === 'ar' ? 'متوسط وقت التجهيز اليومي (بالدقائق)' : 'Daily Average Preparation Time (in Minutes)'}</CardTitle>
        </CardHeader>
        <CardContent>
          <StaffPerformanceChart 
            data={chartData} 
            barDataKey="prep_time"
            barLabel={language === 'ar' ? 'دقائق' : 'Minutes'}
            formatter={(value) => `${Math.round(value)} ${language === 'ar' ? 'دقيقة' : 'min'}`}
          />
        </CardContent>
      </Card>
      
      <Card>
        <CardHeader>
          <CardTitle>{language === 'ar' ? 'ملخص وقت التجهيز' : 'Preparation Time Summary'}</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{language === 'ar' ? 'التاريخ' : 'Date'}</TableHead>
                <TableHead className="text-end">{language === 'ar' ? 'متوسط وقت التجهيز' : 'Average Prep Time'}</TableHead>
                <TableHead className="text-end">{language === 'ar' ? 'عدد الطلبات' : 'Orders Count'}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {preparationTimeData.map((row) => (
                <TableRow key={row.date}>
                  <TableCell className="font-medium">{format(new Date(row.date), "PPP")}</TableCell>
                  <TableCell className="text-end">{formatDuration(row.avgTimeInMinutes, language)}</TableCell>
                  <TableCell className="text-end">{row.orderCount}</TableCell>
                </TableRow>
              ))}
              {preparationTimeData.length === 0 && (
                <TableRow>
                  <TableCell colSpan={3} className="h-24 text-center">
                    {language === 'ar' ? 'لا توجد بيانات للعرض.' : 'No data to display.'}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
