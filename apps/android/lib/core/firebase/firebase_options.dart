import 'package:firebase_core/firebase_core.dart';

/// Gercek Firebase projesi (sonar-finance). Bu degerler gizli anahtar degildir.
/// Emulator ile denemek icin: --dart-define=USE_EMULATOR=true
class DefaultFirebaseOptions {
  static const FirebaseOptions currentPlatform = FirebaseOptions(
    apiKey: 'AIzaSyC37KHMPK0R2tcDR1tHdOWuHNjQYV6b1zk',
    appId: '1:279576356773:android:c105e5c74f4efbfaa1aa4c',
    messagingSenderId: '279576356773',
    projectId: 'sonar-finance',
    storageBucket: 'sonar-finance.firebasestorage.app',
  );
}
