
"use client";

import * as React from "react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useLanguage } from "@/components/language-provider";
import { DatePicker } from "@/components/ui/datepicker";
import { useRealtimeCachedCollection } from "@/hooks/use-realtime-cached-collection";
import type { Order, OrderItem, Governorate } from "@/lib/types";
import { Skeleton } from "@/components/ui/skeleton";
import { subDays } from "date-fns";
import { formatCurrency } from "@/lib/utils";
import { Bar, BarChart, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { useIsMobile } from "@/hooks/use-mobile";
import { ShieldAlert, Package, TrendingUp } from "lucide-react";
import { useUser } from "@/firebase";

export default function ProductsComparisonReportPage() {
  const { language, isRTL } = useLanguage();
  const isMobile = useIsMobile();
  const { user } = useUser();
  const hasAccess = user?.governorateId === 'all' || user?.email === 'emergency.admin@elezz.com';

  const [fromDate, setFromDate] = React.useState<Date | undefined>(subDays(new Date(), 7));
  const [toDate, setToDate] = React.useState<Date | undefined>(new Date());
  
  const { data: allOrders, isLoading: isLoadingOrders } = useRealtimeCachedCollection<Order>('orders');
  const { data: governorates, isLoading: isLoadingGovs } = useRealtimeCachedCollection<Governorate>('governorates');

  const reportData = React.useMemo(() => {
    if (!allOrders || !fromDate || !toDate || !governorates) return [];
    
    const from = fromDate.getTime();
    const to = toDate.getTime() + (24 * 60 * 60 * 1000);
    
    // Product Name -> { GovId -> Quantity }
    const comparisonMap = new Map<string, Record<string, number>>();
    const productsList = new Set<string>();

    const filteredOrders = allOrders.filter(order => {
        if (!order.createdAt || order.status === 'ملغي') return false;
        const orderTime = new Date(order.createdAt).getTime();
        return orderTime >= from && orderTime <= to;
    });

    filteredOrders.forEach(order => {
        const govId = order.governorateId || "alex";
        const items: OrderItem[] = order.items ? (Array.isArray(order.items) ? order.items : Object.values(order.items)) : [];
        
        items.forEach(item => {
            if (!item.productName) return;
            productsList.add(item.productName);
            
            const productData = comparisonMap.get(item.productName) || {};
            productData[govId] = (productData[govId] || 0) + (Number(item.quantity) || 0);
            comparisonMap.set(item.productName, productData);
        });
    });

    return Array.from(productsList).map(productName => {
        const branchData = comparisonMap.get(productName)!;
        let totalQty = 0;
        const row: any = { name: productName };
        
        governorates.forEach(gov => {
            const qty = branchData[gov.id] || 0;
            row[gov.id] = qty;
            totalQty += qty;
        });
        
        row.total = totalQty;
        return row;
    }).sort((a, b) => b.total - a.total).slice(0, 15); // Top 15 products for chart
  }, [allOrders, governorates, fromDate, toDate]);

  if (!hasAccess) {
    return (
        <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4">
            <ShieldAlert className="h-16 w-16 text-destructive" />
            <h2 className="text-2xl font-bold">{language === 'ar' ? 'غير مصرح' : 'Unauthorized'}</h2>
            <p className="text-muted-foreground">{language === 'ar' ? 'هذا التقرير مخصص للمسؤولين عن كافة المحافظات فقط.' : 'This report is for multi-branch admins only.'}</p>
        </div>
    );
  }

  if (isLoadingOrders || isLoadingGovs) {
    return (
      <div className="space-y-8">
        <PageHeader title={language === 'ar' ? 'مقارنة المنتجات بين الفروع' : 'Products Branch Comparison'} />
        <Skeleton className="h-10 w-full max-w-sm" />
        <Skeleton className="h-[450px] w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader title={language === 'ar' ? 'مقارنة المنتجات بين الفروع' : 'Products Branch Comparison'} />

      <div className="flex flex-wrap items-center gap-4">
        <DatePicker date={fromDate} onDateChange={setFromDate} placeholder={language === 'ar' ? 'من تاريخ' : 'From date'} />
        <DatePicker date={toDate} onDateChange={setToDate} placeholder={language === 'ar' ? 'إلى تاريخ' : 'To date'} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{language === 'ar' ? 'توزيع مبيعات الأصناف حسب الفرع' : 'Product Sales Distribution by Branch'}</CardTitle>
          <CardDescription>{language === 'ar' ? 'يوضح الرسم البياني مساهمة كل فرع في مبيعات أفضل 15 منتجاً' : 'Stacked chart showing each branch contribution to top 15 products'}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-[450px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={reportData}
                layout="vertical"
                margin={{ top: 20, right: 30, left: isMobile ? 10 : 100, bottom: 20 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} opacity={0.2} />
                <XAxis type="number" hide />
                <YAxis 
                    dataKey="name" 
                    type="category" 
                    orientation={isRTL ? "right" : "left"}
                    tick={{ fontSize: 11 }}
                    width={isMobile ? 80 : 150}
                />
                <Tooltip 
                    cursor={{ fill: 'hsl(var(--muted))', opacity: 0.1 }}
                    contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                />
                <Legend />
                {governorates?.map((gov, index) => (
                    <Bar 
                        key={gov.id} 
                        dataKey={gov.id} 
                        name={gov.name} 
                        stackId="a" 
                        fill={`hsl(var(--chart-${(index % 6) + 1}))`}
                        radius={index === (governorates.length - 1) ? [0, 4, 4, 0] : [0, 0, 0, 0]}
                    />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{language === 'ar' ? 'جدول المقارنة التفصيلي' : 'Detailed Comparison Table'}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-start sticky left-0 bg-background z-10">{language === 'ar' ? 'المنتج' : 'Product'}</TableHead>
                  {governorates?.map(gov => (
                    <TableHead key={gov.id} className="text-center">{gov.name}</TableHead>
                  ))}
                  <TableHead className="text-center font-bold bg-muted/50">{language === 'ar' ? 'الإجمالي' : 'Total'}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {reportData.map((row) => (
                  <TableRow key={row.name}>
                    <TableCell className="font-medium text-start sticky left-0 bg-background z-10 border-r">{row.name}</TableCell>
                    {governorates?.map(gov => (
                      <TableCell key={gov.id} className="text-center">{row[gov.id] || 0}</TableCell>
                    ))}
                    <TableCell className="text-center font-bold bg-muted/30">{row.total}</TableCell>
                  </TableRow>
                ))}
                {reportData.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={(governorates?.length || 0) + 2} className="h-24 text-center text-muted-foreground">
                      {language === 'ar' ? 'لا توجد بيانات لهذه الفترة.' : 'No data for this period.'}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
