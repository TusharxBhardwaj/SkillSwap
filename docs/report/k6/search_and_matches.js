/* global __ENV */
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  vus: 10,
  duration: '30s',
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:4000';
const TOKEN = __ENV.ACCESS_TOKEN || '';

export default function () {
  const headers = { Authorization: `Bearer ${TOKEN}` };

  const suggest = http.get(`${BASE_URL}/api/v1/search/suggest?q=py`, { headers });
  check(suggest, {
    'suggest 200': (r) => r.status === 200,
    'suggest < 100ms': (r) => r.timings.duration < 100,
  });

  const matches = http.get(`${BASE_URL}/api/v1/matches`, { headers });
  check(matches, {
    'matches 200': (r) => r.status === 200,
  });

  sleep(1);
}
