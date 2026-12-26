declare module "web-push" {
  type Subscription = { endpoint: string; keys: { p256dh: string; auth: string } };
  type Options = {
    vapidDetails: { subject: string; publicKey: string; privateKey: string };
    TTL?: number; urgency?: "very-low" | "low" | "normal" | "high"; timeout?: number;
  };
  export class WebPushError extends Error { statusCode: number; }
  export function generateVAPIDKeys(): { publicKey: string; privateKey: string };
  export function sendNotification(to: Subscription, payload: string, options: Options): Promise<{ statusCode: number }>;
}
