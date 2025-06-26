import { config } from 'dotenv';
config();

import '@/ai/flows/process-order-flow.ts';
import '@/ai/flows/process-returns-flow.ts';
import '@/ai/flows/record-payment-flow.ts';
import '@/ai/flows/record-voucher-flow.ts';
