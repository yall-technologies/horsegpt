"use client";
import { Button } from "@core/ui";

export const PrintButton = ({ label }: { label: string }) => <Button type="button" variant="secondary" onClick={() => window.print()}>{label}</Button>;
