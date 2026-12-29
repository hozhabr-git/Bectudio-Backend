import "server-only";
import { execFile } from "node:child_process";

function pdfCommand(command: "/usr/bin/pdfinfo" | "/usr/bin/pdftotext", args: string[], bytes: Buffer) {
  return new Promise<string>((resolve, reject) => {
    const child = execFile(command,args,{encoding:"utf8",timeout:20000,maxBuffer:512000},(error,stdout)=>{
      if(error) reject(new Error("خواندن PDF کامل نشد؛ یک فایل کوچک‌تر یا نسخهٔ متنی آن را ارسال کنید."));
      else resolve(stdout);
    });
    child.stdin?.on("error",()=>undefined);
    child.stdin?.end(bytes);
  });
}
/** Poppler preserves Persian reading order and table columns better than PDF.js. */
export async function extractOwnerPdf(bytes: Buffer) {
  const info = await pdfCommand("/usr/bin/pdfinfo",["-"],bytes);
  const pages = Number(info.match(/^Pages:\s+(\d+)/m)?.[1]);
  if(!pages || pages>300) throw new Error("پیوست PDF باید حداکثر ۳۰۰ صفحه داشته باشد.");
  const text = (await pdfCommand("/usr/bin/pdftotext",["-layout","-enc","UTF-8","-","-"],bytes))
    .replace(/[\u202a-\u202e\u2066-\u2069\f\0]/g,"")
    .split("\n").map(line=>line.trim()).join("\n").replace(/\n{3,}/g,"\n\n").trim();
  if(!text) throw new Error("این PDF متن قابل استخراج ندارد؛ تصویر صفحه یا نسخهٔ متنی را پیوست کنید.");
  if(text.length>60000) throw new Error("متن PDF بیش از حد طولانی است؛ بخش مرتبط را جداگانه ارسال کنید.");
  return text;
}
