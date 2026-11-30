
"use client";

import * as React from "react";
import { MoreHorizontal, Trash2, Copy, Eye } from "lucide-react";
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
import { WhatsappIcon } from "@/components/icons/whatsapp-icon";
import { formatPhoneNumberForWhatsApp } from "@/lib/utils";
import { useDatabase, useUser } from "@/firebase";
import { ref, remove } from "firebase/database";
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
