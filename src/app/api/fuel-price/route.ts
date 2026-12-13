import { currentUser } from '@/lib/auth';
import { getIsraelFuelPrice } from '@/lib/fuel-price';

const headers = { 'Cache-Control': 'private, no-store' };

export async function GET() {
  if (!(await currentUser())) {
    return Response.json({ error: 'יש להתחבר מחדש.' }, { status: 401, headers });
  }

  const price = await getIsraelFuelPrice();
  return Response.json(price, { headers });
}
