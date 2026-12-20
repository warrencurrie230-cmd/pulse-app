// SHOPPING LIST: everything for your coach's meal plan. Tick things off as you shop.
import { Pressable, Text, View } from 'react-native';
import { useData } from '../lib/store';
import { Button, C, Card, H3, Screen, Small } from '../components/ui';

export default function Shopping() {
  const { data, toggleShop, clearShop } = useData();
  const groups = data.coachPlan?.mealPlan?.shopping || [];
  const all = groups.flatMap(g => g.items), left = all.filter(i => !data.shop[i]).length;

  return (
    <Screen title="Shopping list">
      {!groups.length && <Small>No shopping list yet. Plan your meals in Pulse Coach → Meals, then copy your plan into the Coach tab.</Small>}
      {groups.length > 0 && <Small style={{ marginBottom: 8 }}>{left} of {all.length} items left</Small>}
      {groups.map(g => (
        <Card key={g.group} style={{ marginTop: 10 }}>
          <H3>{g.group}</H3>
          {g.items.map(item => {
            const on = !!data.shop[item];
            return (
              <Pressable key={item} onPress={() => toggleShop(item)} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}>
                <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 1.5, borderColor: on ? C.go : C.line, backgroundColor: on ? C.go : C.bg, alignItems: 'center', justifyContent: 'center' }}>
                  {on && <Text style={{ color: '#fff', fontWeight: '800' }}>✓</Text>}
                </View>
                <Text style={{ flex: 1, color: on ? C.mute : C.ink, textDecorationLine: on ? 'line-through' : 'none', fontSize: 16 }}>{item}</Text>
              </Pressable>
            );
          })}
        </Card>
      ))}
      {groups.length > 0 && <Button kind="ghost" title="Untick everything" style={{ marginTop: 14 }} onPress={clearShop} />}
    </Screen>
  );
}
