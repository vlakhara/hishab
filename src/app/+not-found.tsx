import { Redirect } from 'expo-router';

/** Any unknown link (e.g. an old sign-in link) simply opens Home. */
export default function NotFound() {
  return <Redirect href="/" />;
}
