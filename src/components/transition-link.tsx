"use client";
import Link from 'next/link';
import type {ComponentProps} from 'react';
// Route loading boundaries own pending UI; no second portal or minimum delay.
export function TransitionLink({children,...props}:ComponentProps<typeof Link>){
 return <Link {...props}>{children}</Link>;
}
