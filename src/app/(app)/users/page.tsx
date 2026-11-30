
"use client";

import * as React from "react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { PlusCircle, Users, UserCheck, Truck, ShieldCheck } from "lucide-react";
import { UsersClient } from "./components/client";
import { getUserColumns } from "./components/columns";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AddUserForm } from "./components/add-user-form";
import { useLanguage } from "@/components/language-provider";
import type { User, AppSettings } from "@/lib/types";
import { Skeleton } from "@/components/ui/skeleton";
import { useRealtimeCachedCollection } from "@/hooks/use-realtime-cached-collection";
import { Card, CardContent } from "@/components/ui/card";
import { useDatabase, useMemoFirebase } from "@/firebase";
import { ref } from "firebase/database";
import { useDoc } from "@/firebase";

export default function UsersPage() {
  const { language } = useLanguage();
  const database = useDatabase();
  const [isAddUserOpen, setIsAddUserOpen] = React.useState(false);
  const [editingUser, setEditingUser] = React.useState<User | null>(null);

  const { data: users, isLoading } = useRealtimeCachedCollection<User>('users');
  
  const appSettingsRef = useMemoFirebase(() => database ? ref(database, 'app-settings/main') : null, [database]);
  const { data: appSettings } = useDoc<AppSettings>(appSettingsRef);

  const stats = React.useMemo(() => {
      if (!users) return { total: 0, billable: 0, moderators: 0, couriers: 0, admins: 0 };
      return {
          total: users.length,
          billable: users.filter(u => (u.role === 'Moderator' || u.role === 'Admin') && u.status === 'نشط').length,
          moderators: users.filter(u => u.role === 'Moderator' && u.status === 'نشط').length,
          couriers: users.filter(u => u.role === 'Courier' && u.status === 'نشط').length,
          admins: users.filter(u => u.role === 'Admin' && u.status === 'نشط').length,
      };
  }, [users]);

  const maxUsers = appSettings?.maxUsers || 0;

  const handleSuccess = () => {
    setIsAddUserOpen(false);
    setEditingUser(null);
  }
  
  const columns = getUserColumns(language, setEditingUser);

  return (
    <div className="space-y-6">
      <PageHeader title={language === 'ar' ? 'إدارة المستخدمين والمناديب' : 'Users & Couriers'}>
        <Button onClick={() => setIsAddUserOpen(true)} disabled={isLoading}>
          <PlusCircle className="me-2 h-4 w-4" />
          {language === 'ar' ? 'إضافة مستخدم جديد' : 'Add User'}
        </Button>
      </PageHeader>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card className="bg-primary/5 border-primary/20">
              <CardContent className="p-4 flex items-center gap-3">
                  <div className="p-2 bg-primary/10 rounded-lg text-primary"><Users className="h-5 w-5" /></div>
                  <div className="text-start">
                      <p className="text-[10px] text-muted-foreground uppercase font-bold">{language === 'ar' ? 'إشغال الخطة' : 'Plan Usage'}</p>
                      <p className="text-xl font-black">{stats.billable} <span className="text-[10px] font-normal text-muted-foreground">/ {maxUsers || '∞'}</span></p>
                  </div>
              </CardContent>
          </Card>
          <Card className="bg-orange-50 dark:bg-orange-950/20 border-orange-200 dark:border-orange-800/30">
              <CardContent className="p-4 flex items-center gap-3">
                  <div className="p-2 bg-orange-100 dark:bg-orange-900/30 rounded-lg text-orange-600"><Truck className="h-5 w-5" /></div>
                  <div className="text-start">
                      <p className="text-[10px] text-muted-foreground uppercase font-bold">{language === 'ar' ? 'المناديب (مفتوح)' : 'Couriers (Unlimited)'}</p>
                      <p className="text-xl font-black text-orange-600">{stats.couriers}</p>
                  </div>
              </CardContent>
          </Card>
          <Card className="bg-green-50 dark:bg-green-950/20 border-green-200 dark:border-green-800/30">
              <CardContent className="p-4 flex items-center gap-3">
                  <div className="p-2 bg-green-100 dark:bg-green-900/30 rounded-lg text-green-600"><UserCheck className="h-5 w-5" /></div>
                  <div className="text-start">
                      <p className="text-[10px] text-muted-foreground uppercase font-bold">{language === 'ar' ? 'الوسطاء' : 'Moderators'}</p>
                      <p className="text-xl font-black text-green-600">{stats.moderators}</p>
                  </div>
              </CardContent>
          </Card>
          <Card className="bg-blue-50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-800/30">
              <CardContent className="p-4 flex items-center gap-3">
                  <div className="p-2 bg-blue-100 dark:bg-blue-900/30 rounded-lg text-blue-600"><ShieldCheck className="h-5 w-5" /></div>
                  <div className="text-start">
                      <p className="text-[10px] text-muted-foreground uppercase font-bold">{language === 'ar' ? 'المدراء' : 'Admins'}</p>
                      <p className="text-xl font-black text-blue-600">{stats.admins}</p>
                  </div>
              </CardContent>
          </Card>
      </div>

      {isLoading ? (
        <div className="space-y-4">
            <Skeleton className="h-10 w-full max-w-sm" />
            <Skeleton className="h-64 w-full" />
        </div>
      ) : (
        <UsersClient 
          data={users || []} 
          columns={columns} 
          onUpdate={() => {}} 
          onEdit={setEditingUser}
        />
      )}

      {/* Add User Dialog */}
      <Dialog open={isAddUserOpen} onOpenChange={setIsAddUserOpen}>
        <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{language === 'ar' ? 'إضافة مستخدم جديد' : 'Add New User'}</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <AddUserForm onSuccess={handleSuccess} />
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit User Dialog */}
      <Dialog open={!!editingUser} onOpenChange={(open) => !open && setEditingUser(null)}>
        <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{language === 'ar' ? 'تعديل المستخدم' : 'Edit User'}</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            {editingUser && <AddUserForm userToEdit={editingUser} onSuccess={handleSuccess} />}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
