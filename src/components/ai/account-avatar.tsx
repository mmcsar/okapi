"use client";

import { avatarSrc, type FunzaAccount } from "@/lib/ai/account";

export function AccountAvatar({
  account,
  className,
}: {
  account: FunzaAccount | null | undefined;
  className: string;
}) {
  return <img src={avatarSrc(account)} alt="" className={className} />;
}
