import { useCallback, useEffect, useRef } from 'react'
import { BackHandler } from 'react-native'
import { StackActions, type NavigationProp, type ParamListBase } from '@react-navigation/native'
import { router, useFocusEffect, useLocalSearchParams, useNavigation, useRoute } from 'expo-router'
import { isRootStackReturnTo, isSafeReturnTo } from '@/utils/navigation.utils'

// Về màn returnTo: màn của stack gốc (vd. chi tiết cảnh báo → Đi tới khu vực → Màn B) thì gỡ các màn phía trên cho tới đúng màn
// cũ, để back tiếp về màn đã mở cảnh báo (phiếu công việc…); màn trong tab thì chuyển sang tab đó
function navigateToReturnTo(target: string & Parameters<typeof router.navigate>[0]) {
  if (isRootStackReturnTo(target)) router.dismissTo(target)
  else router.navigate(target)
}

// Nút ‹ cho màn mở từ lối tắt (MOBILE_GUIDE §2.3): màn nhận param returnTo thì trả về hàm quay lại màn đó, không có thì
// undefined (màn tự quyết nút ‹ mặc định hoặc không có). Nút back cứng của Android và vuốt quay lại của iOS cũng về returnTo.
// returnTo chỉ dùng một lần: quay lại xong, hoặc rời tab bằng thanh tab, thì xoá — lần sau bấm tab không còn nút ‹ thừa
export function useReturnBack(): (() => void) | undefined {
  const { returnTo } = useLocalSearchParams<{ returnTo?: string }>()
  const navigation = useNavigation<NavigationProp<ParamListBase>>()
  const route = useRoute()
  const routeKey = route.key
  const target = isSafeReturnTo(returnTo) ? returnTo : null
  // Đã quay về màn đích, còn chờ gỡ màn này khỏi stack của tab khi tab bị rời
  const isPopPending = useRef(false)
  // Màn này đang tự gỡ mình khỏi stack: sự kiện beforeRemove không xử lý lại
  const isSelfRemoving = useRef(false)

  const clearReturnTo = useCallback(() => navigation.setParams({ returnTo: undefined }), [navigation])

  const goBack = useCallback(() => {
    if (!target) return
    const state = navigation.getState()
    // Màn con trong stack của tab (vd. Màn B mở từ Trang chủ, dưới nó là danh sách nhà): đánh dấu để khi đã sang màn đích thì
    // gỡ màn này, lần sau bấm tab thấy màn gốc chứ không thấy lại màn cũ
    // Màn đích cùng tab thì không gỡ: màn trên cùng lúc rời tab chính là màn đích
    const tabState = navigation.getParent()?.getState()
    const tabName = tabState?.type === 'tab' ? tabState.routes[tabState.index]?.name : undefined
    const isSameTab = tabName !== undefined && target.startsWith(`/(tabs)/${tabName}`)
    // Màn con (không phải màn gốc index của stack tab). Không chỉ dựa vào state.index: tab mở lần đầu bằng lối tắt có state rút gọn
    // (index 0, màn gốc anchor chưa chèn) nên màn con trông như màn gốc và không được gỡ, lần sau bấm tab vẫn thấy màn cũ
    const isStackChild = state?.type !== 'tab' && ((state?.index ?? 0) > 0 || route.name !== 'index')
    isPopPending.current = isStackChild && !isSameTab
    clearReturnTo()
    navigateToReturnTo(target)
  }, [target, navigation, route.name, clearReturnTo])

  // Back cứng của Android khi màn đang hiện
  useFocusEffect(
    useCallback(() => {
      if (!target) return
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        goBack()
        return true
      })
      return () => subscription.remove()
    }, [target, goBack]),
  )

  // Vuốt quay lại của iOS gỡ màn này và lộ ra màn gốc của tab (vd. danh sách nhà, không có nút ‹ về Trang chủ): sau khi gỡ
  // thì đi tiếp về returnTo, để vuốt và bấm ‹ về cùng một chỗ
  useEffect(() => {
    if (!target) return
    return navigation.addListener('beforeRemove', event => {
      const actionType = event.data.action.type
      if (isSelfRemoving.current || (actionType !== 'POP' && actionType !== 'GO_BACK')) return
      navigateToReturnTo(target)
    })
  }, [target, navigation])

  // Rời cả tab (không phải mở màn con trong cùng stack) thì bỏ returnTo; nếu vừa bấm ‹ thì gỡ luôn màn con này khỏi stack của
  // tab (tab đã ẩn nên không thấy hiệu ứng). Màn trong stack nghe tab cha, màn gốc của tab nghe chính nó.
  // Một màn của stack gốc che cả bộ tab (chi tiết cảnh báo, phiếu công việc mở từ màn này) cũng làm màn này mất focus nhưng tab
  // vẫn đang chọn: giữ returnTo, quay lại từ màn đó thì nút ‹ vẫn về đúng chỗ đã mở màn này
  useEffect(() => {
    const tabNavigation = navigation.getState()?.type === 'tab' ? navigation : navigation.getParent()
    return tabNavigation?.addListener('blur', () => {
      if (isPopPending.current) {
        isPopPending.current = false
        isSelfRemoving.current = true
        // Tab mở lần đầu bằng lối tắt chỉ có đúng màn này trong stack (chưa có màn gốc): thay bằng màn gốc index, vì pop không có
        // màn nào để lùi về (action không ai xử lý)
        const stackState = navigation.getState()
        navigation.dispatch(stackState && stackState.routes.length > 1 ? StackActions.pop() : StackActions.replace('index'))
        return
      }
      if (!target) return
      const tabState = tabNavigation.getState()
      const ownTab = tabState?.routes.find(
        route => route.key === routeKey || Boolean(route.state?.routes.some(child => child.key === routeKey)),
      )
      const isOwnTabSelected = ownTab !== undefined && tabState?.routes[tabState.index]?.key === ownTab.key
      if (!isOwnTabSelected) clearReturnTo()
    })
  }, [target, navigation, routeKey, clearReturnTo])

  return target ? goBack : undefined
}
