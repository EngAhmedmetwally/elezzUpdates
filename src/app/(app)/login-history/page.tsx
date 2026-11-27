
"use client";

import * as React from "react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useLanguage } from "@/components/language-provider";
import { useRealtimeCachedCollection } from "@/hooks/use-realtime-cached-collection";
import type { LoginLog } from "@/lib/types";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { MapPin, Monitor, Clock, ShieldAlert, LogOut, LogIn, ExternalLink } from "lucide-react";
import { format } from "date-fns";
import { useUser } from "@/firebase";
import { Button } from "@/components/ui/button";

export default function LoginHistoryPage() {
  const { language } = useLanguage();
  const { user: authUser } = useUser();
  const isSuperAdmin = authUser?.email === 'emergency.admin@elezz.com';

  const { data: logs, isLoading } = useRealtimeCachedCollection<LoginLog>('login-logs');

  const sortedLogs = React.useMemo(() => {
    return [...(logs || [])].sort((a, b) => new Date(b.loginTime).getTime() - new Date(a.loginTime).getTime());
  }, [logs]);

  if (!isSuperAdmin) {
    return (
        <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4">
            <ShieldAlert className="h-16 w-16 text-destructive" />
            <h2 className="text-2xl font-bold">{language === 'ar' ? 'غير مصرح' : 'Unauthorized'}</h2>
            <p className="text-muted-foreground">{language === 'ar' ? 'هذه الشاشة مخصصة للمسؤول الرئيسي فقط.' : 'This screen is for the super admin only.'}</p>
        </div>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-8">
        <PageHeader title={language === 'ar' ? 'سجل دخول المستخدمين' : 'User Login History'} />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader title={language === 'ar' ? 'سجل تتبع دخول الموظفين' : 'User Login & Location Tracking'} />
      
      <Card>
        <CardHeader>
            <CardTitle>{language === 'ar' ? 'عمليات الدخول الأخيرة' : 'Recent Activities'}</CardTitle>
            <CardDescription>{language === 'ar' ? 'تتبع أماكن وأوقات دخول وخروج كافة الموظفين.' : 'Track location and timing for all staff sessions.'}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-start">{language === 'ar' ? 'الموظف' : 'User'}</TableHead>
                  <TableHead>{language === 'ar' ? 'وقت الدخول' : 'Login Time'}</TableHead>
                  <TableHead>{language === 'ar' ? 'وقت الخروج' : 'Logout Time'}</TableHead>
                  <TableHead>{language === 'ar' ? 'الموقع' : 'Location'}</TableHead>
                  <TableHead>{language === 'ar' ? 'الجهاز' : 'Browser/Device'}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedLogs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="font-bold text-start">
                        <div className="flex flex-col">
                            <span>{log.userName}</span>
                            <span className="text-[10px] text-muted-foreground font-mono">ID: {log.userId}</span>
                        </div>
                    </TableCell>
                    <TableCell>
                        <div className="flex items-center gap-2 text-green-600 font-medium">
                            <LogIn className="h-3 w-3" />
                            {format(new Date(log.loginTime), "dd/MM HH:mm")}
                        </div>
                    </TableCell>
                    <TableCell>
                        {log.logoutTime ? (
                            <div className="flex items-center gap-2 text-red-600 font-medium">
                                <LogOut className="h-3 w-3" />
                                {format(new Date(log.logoutTime), "dd/MM HH:mm")}
                            </div>
                        ) : (
                            <Badge variant="secondary" className="bg-yellow-100 text-yellow-800 border-yellow-200 animate-pulse">
                                {language === 'ar' ? 'نشط حالياً' : 'Active'}
                            </Badge>
                        )}
                    </TableCell>
                    <TableCell>
                        {log.latitude && log.longitude ? (
                            <Button variant="outline" size="sm" asChild className="h-8 gap-1">
                                <a 
                                    href={`https://www.google.com/maps?q=${log.latitude},${log.longitude}`} 
                                    target="_blank" 
                                    rel="noopener noreferrer"
                                >
                                    <MapPin className="h-3 w-3 text-red-500" />
                                    <span>{language === 'ar' ? 'عرض الموقع' : 'View Map'}</span>
                                    <ExternalLink className="h-2 w-2 opacity-50" />
                                </a>
                            </Button>
                        ) : (
                            <span className="text-xs text-muted-foreground italic">
                                {log.locationStatus === 'denied' ? (language === 'ar' ? 'رُفض الإذن' : 'Denied') : (language === 'ar' ? 'غير متوفر' : 'N/A')}
                            </span>
                        )}
                    </TableCell>
                    <TableCell>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground max-w-[150px] truncate" title={log.userAgent}>
                            <Monitor className="h-3 w-3 shrink-0" />
                            {log.userAgent}
                        </div>
                    </TableCell>
                  </TableRow>
                ))}
                {sortedLogs.length === 0 && (
                    <TableRow>
                        <TableCell colSpan={5} className="h-32 text-center text-muted-foreground">
                            {language === 'ar' ? 'لا توجد سجلات دخول حتى الآن.' : 'No login logs available yet.'}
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
