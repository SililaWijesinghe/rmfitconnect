import { useEffect, useState } from "react";

import { supabase } from "@/integrations/supabase/client";

const BUCKET = "avatars";
const SIGNED_URL_TTL = 60 * 60 * 24 * 7;

const resolved = new Map<string, string | null>();
const pending = new Map<string, Promise<string | null>>();

export function isRemoteUrl(value: string) {
  return /^https?:\/\//i.test(value) || value.startsWith("data:") || value.startsWith("blob:");
}

/**
 * `profiles.avatar_url` stores the object path inside the private `avatars`
 * bucket. Paths are signed on read, because a signed URL saved at upload time
 * silently expires and then every avatar breaks.
 */
export async function resolveAvatarUrl(value?: string | null): Promise<string | null> {
  if (!value) return null;
  if (isRemoteUrl(value)) return value;
  if (resolved.has(value)) return resolved.get(value) ?? null;

  let inFlight = pending.get(value);
  if (!inFlight) {
    inFlight = (async () => {
      const { data, error } = await supabase.storage
        .from(BUCKET)
        .createSignedUrl(value, SIGNED_URL_TTL);
      if (error || !data?.signedUrl) return null;
      return data.signedUrl;
    })().finally(() => pending.delete(value) as unknown as void);
    pending.set(value, inFlight);
  }

  const url = await inFlight;
  // Only cache successes, so a transient failure can retry on the next render.
  if (url) resolved.set(value, url);
  return url;
}

/** Signed URL for an avatar path, or the remote URL unchanged. */
export function useAvatarUrl(value?: string | null): string | null {
  const [url, setUrl] = useState<string | null>(value && isRemoteUrl(value) ? value : null);

  useEffect(() => {
    if (!value) {
      setUrl(null);
      return;
    }
    if (isRemoteUrl(value)) {
      setUrl(value);
      return;
    }
    let active = true;
    resolveAvatarUrl(value).then((next) => {
      if (active) setUrl(next);
    });
    return () => {
      active = false;
    };
  }, [value]);

  return url;
}

export function forgetAvatar(value?: string | null) {
  if (value) resolved.delete(value);
}
