import { Outlet } from 'react-router-dom';
import Navbar from './Navbar';

// NESTED ROUTE layout: Navbar + page (Outlet) + footer
export default function PublicLayout() {
  return (
    <>
      <Navbar />
      <main style={{ minHeight: '78vh' }}><Outlet /></main>
      <footer className="text-center text-muted small py-4 border-top bg-white">MediConnect · College project · Demo data only, not for real medical use</footer>
    </>
  );
}
