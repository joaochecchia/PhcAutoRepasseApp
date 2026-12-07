import { router, type Href } from 'expo-router';
import { BadgeCheck, CheckCircle2 } from 'lucide-react-native';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isHiddenAppleEmail } from '@/api/account';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Notice } from '@/components/notice';
import { Skeleton } from '@/components/skeleton';
import { useAccount } from '@/hooks/use-account';
import { useTheme } from '@/hooks/use-theme';
import { radius, space } from '@/theme';

/**
 * Fim do cadastro com a Apple. A pessoa entra com a Apple neste iPhone; para usar o site ou outro aparelho, precisa de
 * senha e, se escolheu ocultar o e-mail, de um e-mail seu. Tudo é opcional e fica também em Minha conta. As telas de
 * senha e de e-mail abrem por cima desta e voltam para cá, que se atualiza pelo perfil em cache.
 */
export function AppleAccessStep({ onDone }: { onDone: () => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const account = useAccount();
  const profile = account.data;
  const hidden = isHiddenAppleEmail(profile?.email);
  const hasPassword = Boolean(profile?.possuiSenhaLocal);
  const openEmail = () => router.push('/minha-conta/email' as Href);
  const openPassword = () => router.push({ pathname: '/redefinir-senha', params: { origem: 'perfil', modo: 'criar' } });

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xxl }]}>
      <View style={styles.heading}>
        <View style={[styles.accessIcon, { backgroundColor: colors.dealTint }]}>
          <CheckCircle2 size={28} color={colors.deal} />
        </View>
        <AppText variant="display" accessibilityRole="header">
          Conta criada
        </AppText>
        <AppText color="muted">
          Neste iPhone você entra com a Apple. Quer entrar também pelo site e em outros aparelhos? Crie uma senha. Se
          preferir, faça isso depois em Menu › Minha conta.
        </AppText>
      </View>

      {!profile ? (
        account.isError ? (
          <Notice tone="error" message={account.error.message} actionLabel="Tentar de novo" onAction={() => account.refetch()} />
        ) : (
          <Skeleton height={72} />
        )
      ) : (
        <View style={[styles.terms, { backgroundColor: colors.subtle }]}>
          <AppText variant="caption" color="muted">
            E-mail de acesso
          </AppText>
          <AppText variant="bodyStrong" selectable>
            {profile.email}
          </AppText>
          {hidden ? (
            <AppText variant="caption" color="muted">
              Criado pela Apple para esconder o seu e-mail. Para entrar pelo site e receber os códigos, troque por um
              e-mail seu antes de criar a senha.
            </AppText>
          ) : null}
          {hasPassword ? (
            <View style={styles.done}>
              <BadgeCheck size={18} color={colors.deal} />
              <AppText color="deal" variant="bodyStrong">
                Senha criada
              </AppText>
            </View>
          ) : null}
        </View>
      )}

      {profile && !hasPassword ? (
        hidden ? (
          <View style={styles.actions}>
            <Button label="Trocar e-mail" onPress={openEmail} />
            <Button label="Criar senha com este e-mail" variant="secondary" onPress={openPassword} />
          </View>
        ) : (
          <View style={styles.actions}>
            <Button label="Criar senha" onPress={openPassword} />
            <Button label="Trocar e-mail" variant="secondary" onPress={openEmail} />
          </View>
        )
      ) : null}
      <Button label={hasPassword ? 'Concluir' : 'Agora não'} variant={hasPassword ? 'primary' : 'ghost'} onPress={onDone} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.xxl },
  heading: { gap: space.xs },
  terms: { gap: space.md, padding: space.lg, borderRadius: radius.lg },
  accessIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginBottom: space.sm },
  actions: { gap: space.md },
  done: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.xs },
});
