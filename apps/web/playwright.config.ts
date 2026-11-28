import {defineConfig} from "@playwright/test";
export default defineConfig({testDir:"./e2e",workers:1,timeout:90000,use:{
 baseURL:process.env.NEXTAUTH_URL??"http://127.0.0.1:3000",
 launchOptions:process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{}
}});
