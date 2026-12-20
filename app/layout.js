export const metadata = {
  title: "CowPimpin' Admin",
  robots: { index: false, follow: false },
  icons: { icon: '/img/favicon.png', apple: '/img/apple-touch-icon.png' },
};

export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#261A12' };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Raleway:wght@600;700;800&family=Lato:wght@400;700&display=swap" />
      </head>
      <body>{children}</body>
    </html>
  );
}
