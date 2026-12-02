"use client";

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@workspace/ui/components/dialog";
import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";

type WorkspaceDialogSize = "sm" | "md" | "lg" | "xl";

const sizeClassName: Record<WorkspaceDialogSize, string> = {
  sm: "sm:max-w-xl",
  md: "sm:max-w-2xl",
  lg: "sm:max-w-4xl",
  xl: "sm:max-w-6xl",
};

export const WorkspaceDialog = Dialog;
export const WorkspaceDialogTrigger = DialogTrigger;
export const WorkspaceDialogClose = DialogClose;
export const WorkspaceDialogTitle = DialogTitle;
export const WorkspaceDialogDescription = DialogDescription;

export function WorkspaceDialogContent({
  className,
  size = "lg",
  ...props
}: React.ComponentProps<typeof DialogContent> & {
  size?: WorkspaceDialogSize;
}) {
  return (
    <DialogContent
      className={cn(
        "admin-workspace-dialog flex h-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100vw-1rem)] max-w-none grid-rows-none flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-h-[min(90dvh,860px)]",
        sizeClassName[size],
        className
      )}
      {...props}
    />
  );
}

export function WorkspaceDialogHeader({
  className,
  ...props
}: React.ComponentProps<typeof DialogHeader>) {
  return (
    <DialogHeader
      className={cn(
        "admin-workspace-dialog__header shrink-0 border-b px-5 py-3.5 pr-12 text-left sm:px-6 sm:py-4 sm:pr-14",
        className
      )}
      {...props}
    />
  );
}

export function WorkspaceDialogBody({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "admin-workspace-dialog__body min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5",
        className
      )}
      {...props}
    />
  );
}

export function WorkspaceDialogFooter({
  className,
  ...props
}: React.ComponentProps<typeof DialogFooter>) {
  return (
    <DialogFooter
      className={cn(
        "admin-workspace-dialog__footer shrink-0 border-t px-5 py-3.5 sm:px-6",
        className
      )}
      {...props}
    />
  );
}
