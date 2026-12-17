import 'package:flutter/material.dart';
import 'package:flutter_starter/features/home/home_screen.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('shows an error when Privy initialization throws', (
    tester,
  ) async {
    await tester.pumpWidget(const MaterialApp(home: HomeScreen()));
    await tester.pump();

    expect(find.text('Privy failed to initialize'), findsOneWidget);
    expect(find.textContaining('NotInitializedError'), findsOneWidget);
    expect(find.text('Initializing Privy...'), findsNothing);
  });
}
