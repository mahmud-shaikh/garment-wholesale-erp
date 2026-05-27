import { redirect } from 'next/navigation'

// Landing page redirects to login or dashboard
// (AuthProvider handles the actual routing)
export default function HomePage() {
  redirect('/dashboard')
}
