// Frontend tests for the v3 features. Run: npm test
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { generateSlots } from '../utils/slots';
import { formatCountdown, timeAgo } from '../utils/format';
import DoctorCard from '../components/DoctorCard';
import CheckoutModal from '../components/CheckoutModal';
import * as paymentService from '../services/paymentService';
import * as appointmentService from '../services/appointmentService';

vi.mock('../services/paymentService');
vi.mock('../services/appointmentService');

describe('slot preview + formatting helpers', () => {
  test('generateSlots follows the backend rule (length, buffer, last slot must fit)', () => {
    expect(generateSlots('09:00', '11:00', 30)).toEqual(['09:00', '09:30', '10:00', '10:30']);
    expect(generateSlots('09:00', '10:30', 20, 10)).toEqual(['09:00', '09:30', '10:00']);
    expect(generateSlots('11:00', '09:00', 30)).toEqual([]);
  });
  test('countdown and time-ago', () => {
    expect(formatCountdown(299.4)).toBe('4:59');
    expect(formatCountdown(-5)).toBe('0:00');
    expect(timeAgo(new Date(Date.now() - 5 * 3600000).toISOString())).toBe('5 h ago');
  });
});

describe('DoctorCard (v3)', () => {
  const doc = { id: '1', user: { name: 'Dr. Test' }, specialization: 'Cardiologist', hospital: 'City Hospital', city: 'Patiala', languages: ['English', 'Hindi'], experience: 5, rating: 4.6, ratingCount: 12, fee: 700, nextAvailable: { date: '2026-12-09', time: '10:00' } };
  test('shows city, languages, reviews and the next available slot', () => {
    render(<MemoryRouter><DoctorCard doctor={doc} /></MemoryRouter>);
    expect(screen.getByText('Patiala')).toBeInTheDocument();
    expect(screen.getByText('English, Hindi')).toBeInTheDocument();
    expect(screen.getByText(/12 reviews/)).toBeInTheDocument();
    expect(screen.getByTestId('next-available')).toHaveTextContent('10:00 AM');
  });
  test('says so when there is no free slot', () => {
    render(<MemoryRouter><DoctorCard doctor={{ ...doc, nextAvailable: null }} /></MemoryRouter>);
    expect(screen.getByTestId('next-available')).toHaveTextContent('No free slot');
  });
});

describe('CheckoutModal (hold -> pay -> confirm)', () => {
  const appt = { id: 'a1', fee: 800, mode: 'video', date: '2026-12-09', slot: '10:00', holdExpiresAt: new Date(Date.now() + 240000).toISOString(), doctor: { specialization: 'Cardiologist', user: { name: 'Dr. Test' } } };
  beforeEach(() => {
    paymentService.config.mockResolvedValue({ provider: 'mock' });
    paymentService.createOrder.mockResolvedValue({ id: 'order_1', provider: 'mock', amount: 800 });
    paymentService.mockPay.mockResolvedValue({ orderId: 'order_1', paymentId: 'pay_1', signature: 'sig' });
    appointmentService.confirm.mockResolvedValue({ ...appt, status: 'confirmed' });
  });
  test('shows the hold countdown and completes the payment flow in order', async () => {
    const onPaid = vi.fn();
    render(<CheckoutModal appointment={appt} onPaid={onPaid} onClose={() => {}} onExpired={() => {}} />);
    expect(screen.getByTestId('hold-timer').textContent).toMatch(/^[34]:\d\d$/);
    const payBtn = await screen.findByRole('button', { name: /Pay ₹800/ });
    await waitFor(() => expect(payBtn).not.toBeDisabled());
    fireEvent.click(payBtn);
    await waitFor(() => expect(onPaid).toHaveBeenCalled());
    expect(appointmentService.confirm).toHaveBeenCalledWith('a1', { orderId: 'order_1', paymentId: 'pay_1', signature: 'sig' });
  });
  test('shows the server error when confirmation fails', async () => {
    appointmentService.confirm.mockRejectedValue({ response: { status: 400, data: { message: 'Payment signature is invalid' } } });
    render(<CheckoutModal appointment={appt} onPaid={() => {}} onClose={() => {}} onExpired={() => {}} />);
    const payBtn = await screen.findByRole('button', { name: /Pay ₹800/ });
    await waitFor(() => expect(payBtn).not.toBeDisabled());
    fireEvent.click(payBtn);
    expect(await screen.findByText(/signature is invalid/i)).toBeInTheDocument();
  });
});
