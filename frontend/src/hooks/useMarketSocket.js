import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  applySimulatedMarketStep,
  applySocketIndexUpdate,
  applySocketPriceUpdate,
} from '../redux/features/marketSlice';
import { evaluatePendingLimitOrders } from '../redux/features/ordersSlice';
import { marketSocketService } from '../services/socketService';

export function useMarketSocket() {
  const dispatch = useDispatch();
  const liveSimulation = useSelector((state) => state.market.liveSimulation);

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
  }, [dispatch, liveSimulation]);
}
