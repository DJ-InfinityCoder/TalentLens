"use client";

import { useRef } from "react";
import { LogOut } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function AccountMenu({ name, initials, signOutAction }: {
  name: string;
  initials: string;
  signOutAction: () => Promise<void>;
}) {
  const signOutForm = useRef<HTMLFormElement>(null);

  return (
    <>
      <form ref={signOutForm} action={signOutAction} hidden />
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger className="app-avatar" aria-label="Account menu">
          <Avatar><AvatarFallback>{initials}</AvatarFallback></Avatar>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="app-account-menu" align="end" sideOffset={8} aria-label="Recruiter account">
          <DropdownMenuLabel className="px-2 py-1.5 font-semibold">{name}</DropdownMenuLabel>
          <DropdownMenuSeparator className="app-account-divider my-1 h-px" />
          <DropdownMenuItem onSelect={() => signOutForm.current?.requestSubmit()}>
            <LogOut size={15} aria-hidden="true" /> Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
