import { Link, Route, Routes } from 'react-router-dom';
import HealthPage from './pages/HealthPage';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HealthPage />} />
      <Route path="*" element={<main className="p-8"><h1>Page not found</h1><Link to="/" className="text-brand-600 underline">Return home</Link></main>} />
    </Routes>
  );
}
