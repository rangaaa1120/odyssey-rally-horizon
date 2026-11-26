import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import './globals.css'
import './rally-interface.css'

const geist = localFont({ src: './fonts/Geist-latin-variable.woff2', weight: '100 900', variable: '--font-geist', display: 'swap' })
const display = localFont({
  src: [
    { path: './fonts/BarlowCondensed-500.woff2', weight: '500' },
    { path: './fonts/BarlowCondensed-600.woff2', weight: '600' },
    { path: './fonts/BarlowCondensed-700.woff2', weight: '700' },
    { path: './fonts/BarlowCondensed-800.woff2', weight: '800' },
    { path: './fonts/BarlowCondensed-900.woff2', weight: '900' },
  ],
  variable: '--font-display',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'ODYSSEY — Rally Horizon',
  description: 'Find your limit. Leave it behind. A playable 3D alpine rally experience with keyboard and touch controls.',
  generator: 'v0.app',
  icons: {
    icon: [
      {
        url: '/icon-light-32x32.png',
        media: '(prefers-color-scheme: light)',
      },
      {
        url: '/icon-dark-32x32.png',
        media: '(prefers-color-scheme: dark)',
      },
      {
        url: '/icon.svg',
        type: 'image/svg+xml',
      },
    ],
    apple: '/apple-icon.png',
  },
}

export const viewport: Viewport = {
  colorScheme: 'dark',
  themeColor: '#121616',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <body className={`${geist.variable} ${display.variable} antialiased`}>
        {children}
      </body>
    </html>
  )
}
