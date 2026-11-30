
"use client";

import * as React from "react";
import { MoreHorizontal, Trash2, Copy, Eye, Hash, Loader2 } from "lucide-react";
import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import type { Order } from "@/lib/types";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { WhatsappIcon } from "@/components/icons/whatsapp-icon";
import { formatPhoneNumberForWhatsApp } from "@/lib/utils";
import { useDatabase, useUser } from "@/firebase";
import { ref, remove, update, get } from "firebase/database";
import { useToast } from "@/hooks/use-toast";

interface RowActionsProps {
  order: Order;
  onUpdate: () => void;
}

export function RowActions({ order, onUpdate }: RowActionsProps) {
  const { language } = useLanguage();
  const { user } = useUser();
  const database = useDatabase();
  const { toast } = useToast();
  
  const [isDeleteAlertOpen, setIsDeleteAlertOpen] = React.useState(false);
  const [isChangeIdOpen, setIsChangeIdOpen] = React.useState(false);
  const [newId, setNewId] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const isAdmin = user?.role === 'Admin' || user?.email === 'emergency.admin@elezz.com';
  const canDelete = isAdmin || user?.permissions?.orders?.delete;

  const handleWhatsApp = () => {
    if (order.customerPhone1) {
      const phoneNumber = formatPhoneNumberForWhatsApp(order.customerPhone1);
      window.open(`https://wa.me/${phoneNumber}`, '_blank', 'noopener,noreferrer');
    }
  };

  const handleDelete = async () => {
      if (!database || !order.path) return;
      try {
          await remove(ref(database, order.path));
          toast({ title: language === 'ar' ? 'تم حذف الطلب بنجاح' : 'Order deleted successfully' });
          onUpdate();
          setIsDeleteAlertOpen(false);
      } catch (e: any) {
          toast({ variant: 'destructive', title: 'Error', description: e.message });
      }
  };

  const handleChangeId = async () => {
    if (!database || !order.path || !newId) return;
    
    setIsSubmitting(true);
    try {
        // 1. Check if new ID already exists
        const checkSnap = await get(ref(database, `order-lookup/${newId}`));
        if (checkSnap.exists()) {
            toast({ 
                variant: 'destructive', 
                title: language === 'ar' ? 'الرقم موجود بالفعل' : 'ID Already Exists',
                description: language === 'ar' ? 'هذا الرقم مستخدم لطلب آخر، اختر رقماً مختلفاً.' : 'This ID is already used by another order.'
            });
            setIsSubmitting(false);
            return;
        }

        const updates: { [key: string]: any } = {};
        const oldId = order.id;

        // 2. Update the ID inside the order record
        updates[`${order.path}/id`] = newId;
        
        // 3. Update lookup table
        updates[`order-lookup/${newId}`] = order.path;
        
        // 4. Update customer-orders index
        if (order.customerPhone1) {
            updates[`customer-orders/${order.customerPhone1}/${oldId}`] = null;
            updates[`customer-orders/${order.customerPhone1}/${newId}`] = true;
        }

        await update(ref(database), updates);
        
        toast({ title: language === 'ar' ? 'تم تغيير الرقم بنجاح' : 'ID Changed Successfully' });
        setIsChangeIdOpen(false);
        onUpdate();
    } catch (e: any) {
        toast({ variant: 'destructive', title: 'Error', description: e.message });
    } finally {
        setIsSubmitting(false);
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="h-8 w-8 p-0" disabled={!order.id}>
            <span className="sr-only">Open menu</span>
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>{language === 'ar' ? 'الإجراءات' : 'Actions'}</DropdownMenuLabel>
          <DropdownMenuItem onClick={() => {
              navigator.clipboard.writeText(order.id);
              toast({ title: language === 'ar' ? 'تم نسخ الرقم' : 'Copied' });
          }}>
            <Copy className="me-2 h-4 w-4" />
            {language === 'ar' ? 'نسخ رقم الطلب' : 'Copy Order ID'}
          </DropdownMenuItem>
          
          {isAdmin && (
              <DropdownMenuItem onSelect={() => setIsChangeIdOpen(true)}>
                <Hash className="me-2 h-4 w-4" />
                {language === 'ar' ? 'تغيير رقم الطلب' : 'Change Order ID'}
              </DropdownMenuItem>
          )}

          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href={`/orders/${order.id}`}>
                <Eye className="me-2 h-4 w-4" />
                {language === 'ar' ? 'عرض التفاصيل' : 'View details'}
            </Link>
          </DropdownMenuItem>
           <DropdownMenuItem onSelect={handleWhatsApp}>
            <WhatsappIcon className="me-2 h-4 w-4 text-green-500" />
            <span>{language === 'ar' ? 'إرسال واتساب' : 'Send WhatsApp'}</span>
          </DropdownMenuItem>
          
          {canDelete && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem 
                    className="text-destructive focus:text-destructive focus:bg-destructive/10"
                    onSelect={() => setTimeout(() => setIsDeleteAlertOpen(true), 100)}
                >
                    <Trash2 className="me-2 h-4 w-4" />
                    {language === 'ar' ? 'حذف الطلب نهائياً' : 'Delete Order'}
                </DropdownMenuItem>
              </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Change ID Dialog */}
      <Dialog open={isChangeIdOpen} onOpenChange={setIsChangeIdOpen}>
          <DialogContent>
              <DialogHeader>
                  <DialogTitle>{language === 'ar' ? 'تغيير رقم الطلب' : 'Change Order ID'}</DialogTitle>
                  <DialogDescription>
                      {language === 'ar' 
                        ? 'هذا الإجراء سيقوم بتغيير الرقم التعريفي لهذا السجل فقط. مفيد جداً لحل مشكلة التكرار.' 
                        : 'This action will change the ID for this specific record only. Useful for solving duplicates.'}
                  </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4 text-start">
                  <div className="space-y-2">
                      <Label>{language === 'ar' ? 'الرقم الحالي' : 'Current ID'}</Label>
                      <Input value={order.id} disabled className="bg-muted" />
                  </div>
                  <div className="space-y-2">
                      <Label>{language === 'ar' ? 'الرقم الجديد' : 'New ID'}</Label>
                      <Input 
                        placeholder={language === 'ar' ? 'أدخل الرقم الجديد...' : 'Enter new ID...'} 
                        value={newId} 
                        onChange={(e) => setNewId(e.target.value)}
                        autoFocus
                      />
                  </div>
              </div>
              <DialogFooter>
                  <Button variant="outline" onClick={() => setIsChangeIdOpen(false)} disabled={isSubmitting}>
                      {language === 'ar' ? 'إلغاء' : 'Cancel'}
                  </Button>
                  <Button onClick={handleChangeId} disabled={isSubmitting || !newId}>
                      {isSubmitting && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
                      {language === 'ar' ? 'تحديث الرقم' : 'Update ID'}
                  </Button>
              </DialogFooter>
          </DialogContent>
      </Dialog>

      {/* Delete Alert */}
      <AlertDialog open={isDeleteAlertOpen} onOpenChange={setIsDeleteAlertOpen}>
          <AlertDialogContent>
              <AlertDialogHeader>
                  <AlertDialogTitle>{language === 'ar' ? 'هل أنت متأكد من الحذف؟' : 'Are you absolutely sure?'}</AlertDialogTitle>
                  <AlertDialogDescription>
                      {language === 'ar' 
                        ? `سيتم حذف الطلب رقم (${order.id}) نهائياً من قاعدة البيانات. لا يمكن التراجع عن هذا الإجراء.` 
                        : `This will permanently delete order #${order.id}. This action cannot be undone.`}
                  </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                  <AlertDialogCancel>{language === 'ar' ? 'إلغاء' : 'Cancel'}</AlertDialogCancel>
                  <AlertDialogAction onClick={handleDelete} className="bg-destructive hover:bg-destructive/90">
                      {language === 'ar' ? 'تأكيد الحذف' : 'Delete Permanently'}
                  </AlertDialogAction>
              </AlertDialogFooter>
          </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
