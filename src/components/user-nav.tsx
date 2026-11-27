
"use client";

import { LogOut } from "lucide-react";
import { useLanguage } from "./language-provider";
import { useUser, useAuthActions, useDatabase } from "@/firebase";
import { useRouter } from "next/navigation";
import { ref, update } from "firebase/database";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function UserNav() {
  const { language } = useLanguage();
  const { logout } = useAuthActions();
  const { user } = useUser();
  const database = useDatabase();
  const router = useRouter();

  const handleLogout = async () => {
    const logId = localStorage.getItem('currentLoginLogId');
    if (logId && database) {
        try {
            await update(ref(database, `login-logs/${logId}`), {
                logoutTime: new Date().toISOString()
            });
        } catch (e) {
            console.error("Failed to record logout time", e);
        }
    }
    localStorage.removeItem('currentLoginLogId');
    logout();
    router.replace('/');
  }

  const avatarUrl = user?.avatarUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user?.username || 'default'}`;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="relative h-8 w-8 rounded-full">
          <Avatar className="h-9 w-9">
            <AvatarImage src={avatarUrl} alt={user?.name || ''} />
            <AvatarFallback>{user?.name?.charAt(0) || 'U'}</AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-56" align="end" forceMount>
        <DropdownMenuLabel className="font-normal">
          <div className="flex flex-col space-y-1">
            <p className="text-sm font-medium leading-none">{user?.name || (language === 'ar' ? 'مستخدم' : 'User')}</p>
            <p className="text-xs leading-none text-muted-foreground">
              {user?.email || ''}
            </p>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={handleLogout}>
          <LogOut className="me-2 h-4 w-4" />
          <span>{language === 'ar' ? 'تسجيل الخروج' : 'Log out'}</span>
          <DropdownMenuShortcut>⇧⌘Q</DropdownMenuShortcut>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
