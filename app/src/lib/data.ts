import { createDemoData } from "./demoData";
import { createSupabaseData } from "./supabaseData";
import type { DataSource } from "./types";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/** Without Supabase settings the app runs on demo data, so the interface can be tried right away. */
export const data: DataSource = url && key ? createSupabaseData(url, key) : createDemoData();
