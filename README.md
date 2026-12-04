This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
# student-support-web-frontend
# student-support-web-frontend

## Push thông báo SOS ra trình duyệt (Firebase Cloud Messaging)

Backend gửi push khi SOS quá 3 phút chưa ai tiếp nhận (báo chuyên viên dự phòng) và quá 8 phút (báo đầu mối giám sát / quản trị viên). Thiếu cấu hình thì web vẫn chạy, chỉ không có push.

1. Firebase Console (cùng project với app Android) → **Project settings** → **General** → **Your apps** → **Add app** → Web `</>`, copy khối `firebaseConfig`.
2. Tab **Cloud Messaging** → **Web Push certificates** → **Generate key pair**, copy chuỗi key (VAPID). Kiểm tra **Firebase Cloud Messaging API (V1)** đang *Enabled*.
3. Thêm vào `.env.local` (không commit; các giá trị này công khai trên trình duyệt nên không cần giấu như khóa backend):

   ```
   NEXT_PUBLIC_FIREBASE_API_KEY=...
   NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...
   NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
   NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=...
   NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
   NEXT_PUBLIC_FIREBASE_APP_ID=...
   NEXT_PUBLIC_FIREBASE_VAPID_KEY=...
   ```

4. Khởi động lại `npm run dev` (Next chỉ đọc biến `NEXT_PUBLIC_*` lúc khởi động), đăng nhập bằng tài khoản chuyên viên hoặc quản trị viên, bấm **Cho phép** khi trình duyệt hỏi quyền thông báo.
5. Backend phải có `FIREBASE_CREDENTIALS_PATH` (xem README của SE100-backend).

Ghi chú:
- Chỉ chạy trên `localhost` hoặc HTTPS. Đã bấm **Chặn** thì mở lại quyền trong cài đặt trang của trình duyệt.
- Mã nguồn: `src/lib/push/web-push.ts` (đăng ký/gỡ token) và `public/firebase-messaging-sw.js` (nhận push khi tab ở nền, bấm vào mở `/tickets/{id}`). Phiên bản Firebase trong service worker (`13.4.0`) phải trùng phiên bản trong `package.json`.
- Nội dung push luôn chung chung, không có tên sinh viên hay lý do.
