
"use client";

import * as React from "react";
import { MoreHorizontal, Trash2, Copy, Eye, Hash, Loader2, RefreshCw } from "lucide-react";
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
import { ref, remove, update, get, runTransaction } from "firebase/database";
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

  const handleAutoGenerateNewId = async () => {
    if (!database || !order.path) return;
    
    setIsSubmitting(true);
    try {
        // 1. Generate new ID using the counter (Same logic as New Order)
        const transactionResult = await runTransaction(ref(database, 'counters/orders'), (current) => {
            if (current === null) return 20001;
            return current + 1;
        });

        if (!transactionResult.committed) throw new Error('Failed to generate new sequential ID');
        const generatedId = String(transactionResult.snapshot.val());

        const updates: { [key: string]: any } = {};
        const oldId = order.id;

        // 2. Update the ID inside the order record
        updates[`${order.path}/id`] = generatedId;
        
        // 3. Update lookup table to point to this order path
        updates[`order-lookup/${generatedId}`] = order.path;
        
        // 4. Update customer-orders index
        if (order.customerPhone1) {
            updates[`customer-orders/${order.customerPhone1}/${oldId}`] = null;
            updates[`customer-orders/${order.customerPhone1}/${generatedId}`] = true;
        }

        await update(ref(database), updates);
        
        toast({ 
            title: language === 'ar' ? 'تم توليد رقم جديد' : 'New ID Assigned',
            description: language === 'ar' ? `رقم الطلب الجديد هو: ${generatedId}` : `The new order ID is: ${generatedId}`
        });
        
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
                <RefreshCw className="me-2 h-4 w-4" />
                {language === 'ar' ? 'تغيير الرقم تلقائياً' : 'Auto Change ID'}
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

      {/* Change ID Dialog - Now Fully Automatic */}
      <Dialog open={isChangeIdOpen} onOpenChange={setIsChangeIdOpen}>
          <DialogContent>
              <DialogHeader>
                  <DialogTitle>{language === 'ar' ? 'تغيير رقم الطلب المكرر' : 'Reassign Duplicate ID'}</DialogTitle>
                  <DialogDescription>
                      {language === 'ar' 
                        ? 'سيقوم النظام بسحب رقم تسلسلي جديد من العداد وتخصيصه لهذا الطلب لحل مشكلة التكرار.' 
                        : 'The system will pull a new sequential ID from the counter and assign it to this order to solve the duplication.'}
                  </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4 text-start">
                  <div className="p-4 bg-muted rounded-lg space-y-2 border">
                      <p className="text-xs text-muted-foreground uppercase tracking-wider">{language === 'ar' ? 'البيانات الحالية' : 'Current Info'}</p>
                      <div className="flex justify-between items-center">
                          <span className="text-sm font-medium">{language === 'ar' ? 'الرقم المكرر:' : 'Duplicate ID:'}</span>
                          <span className="font-mono font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded border border-red-100">{order.id}</span>
                      </div>
                      <div className="flex justify-between items-center">
                          <span className="text-sm font-medium">{language === 'ar' ? 'العميل:' : 'Customer:'}</span>
                          <span className="text-sm">{order.customerName}</span>
                      </div>
                  </div>
                  
                  <div className="bg-blue-50 border border-blue-100 p-3 rounded-lg text-blue-800 text-xs flex gap-2">
                      <Hash className="h-4 w-4 shrink-0" />
                      <p>{language === 'ar' ? 'سيتم توليد الرقم التالي تلقائياً لضمان عدم حدوث تكرار مرة أخرى.' : 'The next sequential number will be generated automatically to ensure no more conflicts.'}</p>
                  </div>
              </div>
              <DialogFooter>
                  <Button variant="outline" onClick={() => setIsChangeIdOpen(false)} disabled={isSubmitting}>
                      {language === 'ar' ? 'إلغاء' : 'Cancel'}
                  </Button>
                  <Button onClick={handleAutoGenerateNewId} disabled={isSubmitting}>
                      {isSubmitting ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <RefreshCw className="me-2 h-4 w-4" />}
                      {language === 'ar' ? 'توليد رقم جديد فوراً' : 'Generate New ID Now'}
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
