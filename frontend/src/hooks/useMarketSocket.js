import { useEffect } from 'react';
import { useDispatch } from 'react-redux';
import {
  applySimulatedMarketStep,
  applySocketIndexUpdate,
  applySocketPriceUpdate,
} from '../redux/features/marketSlice';
import { evaluatePendingLimitOrders } from '../redux/features/ordersSlice';
import { marketSocketService } from '../services/socketService';

export function useMarketSocket() {
  const dispatch = useDispatch();

  useEffect(() => {
    marketSocketService.connect(
      (payload) => {
        if (payload?.simulated) {
          dispatch(applySimulatedMarketStep());
        } else {
          dispatch(applySocketPriceUpdate(payload));
          dispatch(evaluatePendingLimitOrders());
        }
      },
      (indexPayload) => {
        if (indexPayload?.simulated) return;
        dispatch(applySocketIndexUpdate(indexPayload));
      }
    );

    return () => {
      marketSocketService.disconnect();
    };
  }, [dispatch]);
}
