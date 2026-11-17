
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
import { subDays } from "date-fns";
import { formatCurrency } from "@/lib/utils";
import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid } from "recharts";
import { useIsMobile } from "@/hooks/use-mobile";
import { ShieldAlert, Users, TrendingUp, MapPin } from "lucide-react";
import { useUser } from "@/firebase";

export default function ModeratorsComparisonReportPage() {
  const { language, isRTL } = useLanguage();
  const isMobile = useIsMobile();
  const { user } = useUser();
  const hasAccess = user?.governorateId === 'all' || user?.email === 'emergency.admin@elezz.com';

  const [fromDate, setFromDate] = React.useState<Date | undefined>(subDays(new Date(), 30));
  const [toDate, setToDate] = React.useState<Date | undefined>(new Date());
  
  const { data: allOrders, isLoading: isLoadingOrders } = useRealtimeCachedCollection<Order>('orders');
  const { data: governorates, isLoading: isLoadingGovs } = useRealtimeCachedCollection<Governorate>('governorates');
  const { data: users, isLoading: isLoadingUsers } = useRealtimeCachedCollection<User>('users');

  const { branchStats, moderatorStats } = React.useMemo(() => {
    if (!allOrders || !fromDate || !toDate || !governorates) return { branchStats: [], moderatorStats: [] };
    
    const from = fromDate.getTime();
    const to = toDate.getTime() + (24 * 60 * 60 * 1000);
    
    const branches = new Map<string, { name: string; orders: number; revenue: number }>();
    const mods = new Map<string, { name: string; branch: string; orders: number; revenue: number }>();

    governorates.forEach(g => branches.set(g.id, { name: g.name, orders: 0, revenue: 0 }));

    const filteredOrders = allOrders.filter(order => {
        if (!order.createdAt || order.status === 'ملغي') return false;
        const orderTime = new Date(order.createdAt).getTime();
        return orderTime >= from && orderTime <= to;
    });

    filteredOrders.forEach(order => {
        const govId = order.governorateId || "alex";
        const b = branches.get(govId);
        if (b) {
            b.orders += 1;
            b.revenue += (order.total || 0);
        }

        if (order.moderatorId) {
            const m = mods.get(order.moderatorId) || { name: order.moderatorName, branch: b?.name || govId, orders: 0, revenue: 0 };
            m.orders += 1;
            m.revenue += (order.total || 0);
            mods.set(order.moderatorId, m);
        }
    });

    return {
        branchStats: Array.from(branches.values()).filter(b => b.orders > 0).sort((a,b) => b.revenue - a.revenue),
        moderatorStats: Array.from(mods.values()).sort((a,b) => b.revenue - a.revenue)
    };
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

  if (isLoadingOrders || isLoadingGovs || isLoadingUsers) {
    return (
      <div className="space-y-8">
        <PageHeader title={language === 'ar' ? 'مقارنة الفروع والوسطاء' : 'Branches & Moderators Comparison'} />
        <Skeleton className="h-[450px] w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader title={language === 'ar' ? 'مقارنة الفروع والوسطاء' : 'Branches & Moderators Comparison'} />

      <div className="flex flex-wrap items-center gap-4">
        <DatePicker date={fromDate} onDateChange={setFromDate} placeholder={language === 'ar' ? 'من تاريخ' : 'From date'} />
        <DatePicker date={toDate} onDateChange={setToDate} placeholder={language === 'ar' ? 'إلى تاريخ' : 'To date'} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <Card>
              <CardHeader>
                  <CardTitle>{language === 'ar' ? 'نسبة الإيرادات لكل فرع' : 'Revenue Share by Branch'}</CardTitle>
              </CardHeader>
              <CardContent className="h-[350px]">
                  <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                          <Pie
                            data={branchStats}
                            dataKey="revenue"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            outerRadius={100}
                            innerRadius={60}
                            paddingAngle={5}
                          >
                              {branchStats.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={`hsl(var(--chart-${(index % 6) + 1}))`} />
                              ))}
                          </Pie>
                          <Tooltip formatter={(val) => formatCurrency(Number(val), language)} />
                          <Legend verticalAlign="bottom" />
                      </PieChart>
                  </ResponsiveContainer>
              </CardContent>
          </Card>

          <Card>
              <CardHeader>
                  <CardTitle>{language === 'ar' ? 'عدد الطلبات حسب الفرع' : 'Orders by Branch'}</CardTitle>
              </CardHeader>
              <CardContent className="h-[350px]">
                  <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={branchStats} margin={{ top: 20, right: 30, left: 0, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2} />
                          <XAxis dataKey="name" axisLine={false} tickLine={false} />
                          <YAxis axisLine={false} tickLine={false} orientation={isRTL ? 'right' : 'left'} />
                          <Tooltip />
                          <Bar dataKey="orders" name={language === 'ar' ? 'الطلبات' : 'Orders'} radius={[4, 4, 0, 0]} barSize={40}>
                             {branchStats.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={`hsl(var(--chart-${(index % 6) + 1}))`} />
                              ))}
                          </Bar>
                      </BarChart>
                  </ResponsiveContainer>
              </CardContent>
          </Card>
      </div>

      <Card>
          <CardHeader>
              <CardTitle>{language === 'ar' ? 'أداء الوسطاء حسب الفرع' : 'Moderator Performance by Branch'}</CardTitle>
              <CardDescription>{language === 'ar' ? 'تحليل تفصيلي لإنتاجية كل موظف في فروعهم المختلفة' : 'Detailed analysis of staff productivity across branches'}</CardDescription>
          </CardHeader>
          <CardContent>
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className="text-start">{language === 'ar' ? 'المودريتور' : 'Moderator'}</TableHead>
                            <TableHead className="text-start">{language === 'ar' ? 'الفرع' : 'Branch'}</TableHead>
                            <TableHead className="text-center">{language === 'ar' ? 'الطلبات' : 'Orders'}</TableHead>
                            <TableHead className="text-end">{language === 'ar' ? 'الإيرادات' : 'Revenue'}</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {moderatorStats.map((mod, i) => (
                            <TableRow key={i}>
                                <TableCell className="font-medium text-start">{mod.name}</TableCell>
                                <TableCell className="text-start">
                                    <div className="flex items-center gap-1">
                                        <MapPin className="h-3 w-3 text-muted-foreground" />
                                        {mod.branch}
                                    </div>
                                </TableCell>
                                <TableCell className="text-center font-bold">{mod.orders}</TableCell>
                                <TableCell className="text-end text-primary font-bold">{formatCurrency(mod.revenue, language)}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
              </div>
          </CardContent>
      </Card>
    </div>
  );
}
