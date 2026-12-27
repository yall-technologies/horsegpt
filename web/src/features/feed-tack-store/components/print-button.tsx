"use client";
import { Button } from "@core/ui";

export const PrintButton = () => <Button type="button" variant="primary" onClick={() => window.print()}>Print it</Button>;
