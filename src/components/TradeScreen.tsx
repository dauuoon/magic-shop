import AuctionScreen from './AuctionScreen'
import SaleScreen from './SaleScreen'

export default function TradeScreen({ mode }: { mode: 'sale' | 'auction' }) {
  return mode === 'sale' ? <SaleScreen /> : <AuctionScreen />
}
