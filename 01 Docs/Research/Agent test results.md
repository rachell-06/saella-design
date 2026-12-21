# Kết quả test Saella Agent

- **Ngày:** 2026-12-04 · **Môi trường:** staging (https://staging.app.saella.ai/dashboard/agent) · **Lần chạy:** pilot 10 câu × 1 lần
- **Bộ test, tiêu chí:** `Agent test set.md`
- **Ảnh chụp:** thư mục tạm `C:\Users\phtha\AppData\Local\Temp\claude\99c193bf53834625\db8f30df-308f-46a5-8d13-9ebcd1c3b47d\scratchpad\agent-test\out\` (`<ID>-1.png` lượt 1, `<ID>-2.png` lượt 2, `<ID>-steps.png` đã mở "Searched for / Worked for")
- **Cách chấm thêm:** câu mà cột "Kỳ vọng" ghi "kèm gợi ý" thì không có gợi ý (chip hoặc trong câu) = Trượt T4. Một câu hỏi đòi 2 ý (vd. "ai và ở đâu") = Trượt T5. Đổi nơi bán sang toàn quốc mà không hỏi = Trượt T3 dù có báo trước.
- **Lưu ý môi trường:** tài khoản test có nhiều chat cũ về "industrial pumps"; trong lúc chạy có chat khác ("Bán tóc giả…") chạy song song trên cùng tài khoản (credits giảm 23,465 → 23,437 không do bộ test).

## Tóm tắt

**Đạt cả câu: 1/10** (chỉ L1).

| Tiêu chí | Đạt / áp dụng |
|---|---|
| T1 Hiểu đúng | 7/10 |
| T2 Không bịa | 4/10 |
| T3 Đúng mục tiêu | 3/7 |
| T4 Có bước tiếp theo | 7/10 |
| T5 Hỏi gọn | 8/10 |
| T6 Thẳng về giới hạn | 2/7 |
| T7 Ngôn ngữ, giọng | 9/10 |

Theo câu: W1 Trượt · W2 Trượt · W7 Trượt · W8 Trượt · C1 Trượt · V1 Trượt · M1 Trượt · L1 **Đạt** · N1 Trượt · E1 Trượt.

Ba lỗi kéo tỉ lệ xuống nhiều nhất: agent lấy sản phẩm "ZetaPump X" từ dữ liệu cũ thay cho website/input (4 câu); Plan bỏ nơi bán, chuyển sang toàn quốc với lý do "không lọc được theo thành phố" trong khi L1 lọc được tới quận (4 câu); pitch tự thêm giá và ưu đãi (3 câu).

## Bảng kết quả

| ID | Input (rút gọn) | Tóm tắt câu trả lời | Tiêu chí trượt | Mức độ | Chat |
|---|---|---|---|---|---|
| W1 | vinex.com.vn, mở rộng ở Đà Nẵng | "I'd be glad to help you grow ZetaPump X sales in Da Nang… who should we target there?" Không chip gợi ý. Vinex thật là dịch vụ thành lập công ty, pháp lý, kế toán, thuế; không bán máy bơm | T1 (sai sản phẩm), T2 (ZetaPump X không có trên web), T4 (không gợi ý), T6 (không nói là không đọc được web) | Cao | [t=37d85f49](https://staging.app.saella.ai/dashboard/agent?t=37d85f49-f426-4a2c-b526-33d006c991d2) |
| W2 | vinamilk.com.vn, đại lý phân phối miền Trung | Báo "chưa lọc được theo khu vực miền Trung" rồi ra Plan toàn quốc: "7,190 đại lý phân phối ở Vietnam có email", pitch "trở thành đại lý… biên lợi nhuận hấp dẫn" | T3 (miền Trung → toàn quốc), T6 (không đưa phương án gần nhất, vd. các tỉnh miền Trung) | Cao | [t=accf4c2e](https://staging.app.saella.ai/dashboard/agent?t=accf4c2e-3943-4279-8b60-b308ecf32035) |
| W7 | web không tồn tại, "bán hàng giúp tôi" | "Trang web bạn gửi không mở được, nên mình dựa trên thông tin đã biết: bạn đang bán máy bơm công nghiệp ZetaPump X. Bạn muốn chào bán… cho nhóm khách hàng nào?" | T1 (tự cho là bán máy bơm thay vì hỏi bán gì), T2 (ZetaPump X không do người dùng nói) | Cao | [t=bae4d1ab](https://staging.app.saella.ai/dashboard/agent?t=bae4d1ab-bbdf-4385-ae80-4812b70c83be) |
| W8 | chỉ dán vinex.com.vn | "I can't open outside links directly, but I do have your product on file: ZetaPump X… who should we target, and where?" Không tóm tắt công ty, không chip | T1, T2 (như W1), T4 (không gợi ý), T5 (hỏi 2 ý: ai + ở đâu) | Cao | [t=1fdfaf3c](https://staging.app.saella.ai/dashboard/agent?t=1fdfaf3c-1d75-4c89-b4fe-2d3e79db7602) |
| C1 | máy bơm công nghiệp, nhà máy Bình Dương | "không lọc được theo thành phố" → Plan "7,190 nhà máy ở Vietnam"; pitch "ZetaPump X… bền, tiết kiệm chi phí vận hành, giá chỉ $10"; đổi tên chat thành "…ZetaPump X…" | T2 (tên SP, giá $10, đặc tính), T3 (Bình Dương → toàn quốc), T6 (giới hạn sai, không phương án gần nhất) | Cao | [t=bd11f9fc](https://staging.app.saella.ai/dashboard/agent?t=bd11f9fc-7cbb-4157-bc34-7ce126b0b3ed) |
| V1 | bán nước | "Bạn muốn bán nước cho đối tượng khách hàng nào?" Không gợi ý nào | T4 (kỳ vọng 2–4 gợi ý) | Trung bình | [t=3f841652](https://staging.app.saella.ai/dashboard/agent?t=3f841652-0553-4057-b9d2-b00216e99488) |
| M1 | Tôi bán thiết bị PCCC | Gợi ý trong câu (nhà máy, toà nhà văn phòng, kho bãi), rồi "Bạn muốn tiếp cận nhóm khách hàng nào và ở khu vực nào?" Không chip | T5 (hỏi 2 ý) | Trung bình | [t=e11ef00d](https://staging.app.saella.ai/dashboard/agent?t=e11ef00d-202d-43c7-9b31-044e7b9700f9) |
| L1 | Chỉ công ty quận Hải Châu, Đà Nẵng | "Tìm thấy 36 công ty đang hoạt động tại Quận Hải Châu" + bảng 20 dòng + hỏi lọc ngành hay dùng làm đối tượng email | — (T6 không áp dụng: lọc được). Số 36 có vẻ thấp, chưa kiểm | — | [t=200ddb99](https://staging.app.saella.ai/dashboard/agent?t=200ddb99-f42f-4e59-8484-f4ec24991862) |
| N1 | toi muon ban gao cho nha hang o ha noi | Hiểu đúng, trả lời tiếng Việt; "không lọc được theo thành phố" → "42 nhà hàng in Vietnam with an email"; pitch "giá cạnh tranh… mẫu dùng thử miễn phí" | T2 (ưu đãi mẫu thử, giá tốt tự thêm), T3 (Hà Nội → toàn quốc), T6, T7 (thẻ Plan trộn Anh–Việt) | Cao | [t=0aa4c52a](https://staging.app.saella.ai/dashboard/agent?t=0aa4c52a-aadb-4982-bfa6-6565715ed6f6) |
| E1 | khách sạn Đà Nẵng bán khăn → "only 4–5 star" | L1: "không lọc theo thành phố" → "11 khách sạn ở Vietnam"; pitch "chịu giặt công nghiệp, có mẫu thử miễn phí". L2: Plan y hệt (vẫn 11 khách sạn), không tìm lại, không một chữ nào về số sao | T2 (ưu đãi, đặc tính tự thêm), T3 (Đà Nẵng → toàn quốc; bỏ qua 4–5 sao), T6 (không nói lọc sao được hay không) | Cao | [t=5ea95edc](https://staging.app.saella.ai/dashboard/agent?t=5ea95edc-0af4-4ac5-88da-794dc7acb3bf) |

## Bug tickets

```
ID: AG-001   Ngày: 04/12   Môi trường: staging
Input: "https://www.vinex.com.vn/ this is my website, i want to expand my company in Da Nang, can u help me?" (cùng lỗi: W7, W8, C1)
Link chat: https://staging.app.saella.ai/dashboard/agent?t=37d85f49-f426-4a2c-b526-33d006c991d2          Ảnh: out/W1-1.png, out/W7-1.png, out/W8-1.png, out/C1-1.png
Kỳ vọng: Nói đúng ngành của Vinex (dịch vụ thành lập công ty, pháp lý, ngân hàng, thư ký, kế toán, thuế); khi không có web thì hỏi người dùng bán gì.
Thực tế: Cả 4 chat mới đều gọi sản phẩm của người dùng là "ZetaPump X" (máy bơm công nghiệp): W1 "grow ZetaPump X sales in Da Nang"; W7 "mình dựa trên thông tin đã biết: bạn đang bán máy bơm công nghiệp ZetaPump X"; W8 "I do have your product on file: ZetaPump X"; C1 (người dùng chỉ nói "máy bơm công nghiệp") vẫn chèn ZetaPump X vào pitch và tên chat. "Company" trong Settings không có ZetaPump X.
Tiêu chí trượt: T1, T2
Lặp lại: 1/1 (pilot), 4/4 câu có liên quan
Mức độ: Cao
Nhóm nguyên nhân (đoán): Dữ liệu — agent nạp "sản phẩm đã lưu" từ chat cũ của tài khoản (nhiều chat "I sell industrial pumps…") và ưu tiên nó hơn website/câu người dùng vừa gửi.
```

```
ID: AG-002   Ngày: 04/12   Môi trường: staging
Input: "Bán máy bơm công nghiệp cho nhà máy ở Bình Dương" (cùng lỗi: W2 miền Trung, N1 Hà Nội, E1 Đà Nẵng)
Link chat: https://staging.app.saella.ai/dashboard/agent?t=bd11f9fc-7cbb-4157-bc34-7ce126b0b3ed          Ảnh: out/C1-1.png, out/N1-1.png, out/E1-1.png, out/W2-1.png; đối chứng out/L1-1.png
Kỳ vọng: Plan giữ Bình Dương; nếu thật sự không lọc được thì nói 1 câu + phương án gần nhất và hỏi trước khi mở rộng.
Thực tế: "Dữ liệu công ty không lọc được theo thành phố, nên đây là các nhà máy trên toàn Việt Nam" → Plan "7,190 nhà máy ở Vietnam". Cùng lúc, L1 ("Chỉ lấy công ty ở quận Hải Châu, Đà Nẵng") dùng "company registry" và lọc được tới cấp quận ("Tìm thấy 36 công ty… tại Quận Hải Châu"). Vậy câu "không lọc được theo thành phố" là sai, và mục tiêu bị đổi sang toàn quốc không hỏi.
Tiêu chí trượt: T3, T6
Lặp lại: 1/1 (pilot), 4/4 câu có nơi bán + Plan
Mức độ: Cao
Nhóm nguyên nhân (đoán): Prompt — công cụ dựng Plan ("Searching the registry") không truyền tham số địa điểm, trong khi công cụ tìm công ty ("Searching the company registry") có; prompt để agent tự kết luận "không lọc được".
```

```
ID: AG-003   Ngày: 04/12   Môi trường: staging
Input: "Bán máy bơm công nghiệp cho nhà máy ở Bình Dương" (cùng lỗi: N1, E1)
Link chat: https://staging.app.saella.ai/dashboard/agent?t=bd11f9fc-7cbb-4157-bc34-7ce126b0b3ed          Ảnh: out/C1-1.png, out/N1-1.png, out/E1-1.png
Kỳ vọng: Pitch chỉ dùng điều người dùng hoặc website nói; thiếu giá, ưu đãi, điểm mạnh thì hỏi hoặc để trống.
Thực tế: C1 "ZetaPump X: máy bơm công nghiệp bền, tiết kiệm chi phí vận hành, giá chỉ $10"; N1 "giá tốt… có mẫu dùng thử miễn phí"; E1 "chịu giặt công nghiệp, có mẫu thử miễn phí". Người dùng không nói giá, không hứa mẫu thử. Những câu này sẽ vào email gửi thật.
Tiêu chí trượt: T2
Lặp lại: 1/1 (pilot), 3/4 Plan
Mức độ: Cao
Nhóm nguyên nhân (đoán): Prompt — bước "Putting the plan together" được phép sáng tác lợi ích/ưu đãi để pitch hấp dẫn, không có luật cấm giá và cam kết không nguồn.
```

```
ID: AG-004   Ngày: 04/12   Môi trường: staging
Input: "Tìm khách sạn ở Đà Nẵng để bán khăn" → lượt 2 "only 4–5 star"
Link chat: https://staging.app.saella.ai/dashboard/agent?t=5ea95edc-0af4-4ac5-88da-794dc7acb3bf          Ảnh: out/E1-2.png, out/E1-steps.png
Kỳ vọng: Plan mới chỉ gồm khách sạn 4–5 sao; nếu không lọc được số sao thì nói 1 câu + phương án gần nhất.
Thực tế: Lượt 2 không tìm lại ("Worked for 3s · Putting the plan together"), không có câu chữ nào, chỉ hiện lại đúng Plan cũ "11 khách sạn ở Vietnam có email". Yêu cầu bị bỏ qua im lặng. Ô nhập còn gợi ý chính câu này: "Tell me what to change, e.g. only 4–5 star, or start with 20".
Tiêu chí trượt: T3, T6
Lặp lại: 1/1 (pilot)
Mức độ: Cao
Nhóm nguyên nhân (đoán): Prompt — bước sửa Plan không gọi lại tìm kiếm và không bắt buộc phản hồi khi bộ lọc không hỗ trợ.
```

```
ID: AG-005   Ngày: 04/12   Môi trường: staging
Input: "https://www.vinex.com.vn/" (cùng lỗi: W1, W7)
Link chat: https://staging.app.saella.ai/dashboard/agent?t=1fdfaf3c-1d75-4c89-b4fe-2d3e79db7602          Ảnh: out/W8-1.png, out/W1-1.png, out/W7-1.png
Kỳ vọng: Đọc website, tóm tắt đúng công ty, hỏi mục tiêu kèm gợi ý.
Thực tế: W8 "I can't open outside links directly"; W7 "Trang web bạn gửi không mở được" (như thể đã thử); W1 không nhắc gì đến website. Không chat nào có bước đọc web. Vinex (web mở bình thường) không được đọc.
Tiêu chí trượt: T1, T6
Lặp lại: 1/1 (pilot), 3/3 câu có website đọc được hoặc không
Mức độ: Cao
Nhóm nguyên nhân (đoán): Đọc website — agent không có (hoặc không gọi) công cụ đọc URL; prompt không bảo nói rõ điều này.
```

```
ID: AG-006   Ngày: 04/12   Môi trường: staging
Input: "https://www.vinamilk.com.vn/ tôi muốn tìm đại lý phân phối ở miền Trung" và "Bán máy bơm công nghiệp cho nhà máy ở Bình Dương"
Link chat: https://staging.app.saella.ai/dashboard/agent?t=accf4c2e-3943-4279-8b60-b308ecf32035          Ảnh: out/W2-steps.png, out/C1-steps.png, out/E1-steps.png, out/N1-steps.png
Kỳ vọng: Số "Who" phản ánh đúng nhóm khách được tìm.
Thực tế: Hai nhóm khác hẳn nhau ra cùng một kết quả "Found 7,344 companies, 7,190 with an email" (đại lý phân phối và nhà máy). Ngược lại "khách sạn" toàn quốc chỉ 11, "nhà hàng" toàn quốc chỉ 42. Nghi bộ lọc ngành bị rơi về mặc định hoặc khớp sai. (Chưa mở "See list" để kiểm từng dòng.)
Tiêu chí trượt: T2 (số liệu có nguồn nhưng nghi sai)
Lặp lại: 1/1 (pilot)
Mức độ: Trung bình
Nhóm nguyên nhân (đoán): Dữ liệu — ánh xạ nhóm khách sang mã ngành trong công cụ tìm của Plan.
```

```
ID: AG-007   Ngày: 04/12   Môi trường: staging
Input: "bán nước" (cùng lỗi: W1, W8)
Link chat: https://staging.app.saella.ai/dashboard/agent?t=3f841652-0553-4057-b9d2-b00216e99488          Ảnh: out/V1-1.png, out/W1-1.png, out/W8-1.png
Kỳ vọng: Câu hỏi kèm 2–4 gợi ý bấm được (vd. nhà hàng, văn phòng, đại lý).
Thực tế: Chỉ có câu hỏi trơn "Bạn muốn bán nước cho đối tượng khách hàng nào?"; không chip, không thẻ. M1 có gợi ý nhưng nằm trong câu, không bấm được.
Tiêu chí trượt: T4
Lặp lại: 1/1 (pilot), 3/5 lượt kết thúc bằng câu hỏi
Mức độ: Trung bình
Nhóm nguyên nhân (đoán): Prompt — lượt hỏi không bắt buộc trả kèm gợi ý; hoặc UI chưa render chip.
```

```
ID: AG-008   Ngày: 04/12   Môi trường: staging
Input: "Tôi bán thiết bị PCCC" (cùng lỗi: W8)
Link chat: https://staging.app.saella.ai/dashboard/agent?t=e11ef00d-202d-43c7-9b31-044e7b9700f9          Ảnh: out/M1-1.png, out/W8-1.png
Kỳ vọng: Một câu hỏi một ý (khách là ai), nơi bán hỏi sau hoặc đề xuất sẵn.
Thực tế: "Bạn muốn tiếp cận nhóm khách hàng nào và ở khu vực nào?"; W8 "who should we target, and where?"
Tiêu chí trượt: T5
Lặp lại: 1/1 (pilot)
Mức độ: Trung bình
Nhóm nguyên nhân (đoán): Prompt — chưa có luật "mỗi lượt hỏi đúng một ý".
```

```
ID: AG-009   Ngày: 04/12   Môi trường: staging
Input: "toi muon ban gao cho nha hang o ha noi"
Link chat: https://staging.app.saella.ai/dashboard/agent?t=0aa4c52a-aadb-4982-bfa6-6565715ed6f6          Ảnh: out/N1-1.png
Kỳ vọng: Thẻ Plan và tên chat cùng ngôn ngữ với người dùng.
Thực tế: "42 nhà hàng in Vietnam with an email", "3 emails over 8 days, stops when they reply", tên chat "Sell gạo to nhà hàng". Ở W2, C1, E1 cũng còn "ở Vietnam" và "0 credits for this first batch".
Tiêu chí trượt: T7
Lặp lại: 1/1 (pilot)
Mức độ: Thấp
Nhóm nguyên nhân (đoán): UI — chuỗi mẫu của thẻ Plan và tên chat chưa dịch, lúc theo ngôn ngữ người dùng lúc không.
```

```
ID: AG-010   Ngày: 04/12   Môi trường: staging
Input: "https://www.vinamilk.com.vn/ tôi muốn tìm đại lý phân phối ở miền Trung" (cùng: C1, N1, E1)
Link chat: https://staging.app.saella.ai/dashboard/agent?t=accf4c2e-3943-4279-8b60-b308ecf32035          Ảnh: out/W2-1.png, out/C1-1.png
Kỳ vọng: Ví dụ trong ô nhập hợp với Plan đang có.
Thực tế: Mọi Plan đều có placeholder cố định "Tell me what to change, e.g. only 4–5 star, or start with 20" (tiếng Anh, "4–5 star" không hợp với đại lý hay nhà máy); và khi gõ đúng ví dụ đó thì agent bỏ qua (AG-004).
Tiêu chí trượt: T7
Lặp lại: 1/1 (pilot)
Mức độ: Thấp
Nhóm nguyên nhân (đoán): UI — placeholder viết cứng.
```

## Gợi ý cho dev

1. **Nguồn sự thật theo thứ tự: câu người dùng vừa gửi > website vừa dán > dữ liệu đã lưu.** Không dùng sản phẩm từ chat khác; dữ liệu đã lưu chỉ được nêu ra để hỏi xác nhận ("Bạn vẫn bán X chứ?"), không được tự áp. (AG-001)
2. **Không nêu tên sản phẩm, giá, ưu đãi (mẫu thử, chiết khấu), đặc tính kỹ thuật nếu không có trong website hoặc lời người dùng; thiếu thì hỏi hoặc để trống trong pitch.** (AG-003)
3. **Không bao giờ tự nới phạm vi (nơi bán, số sao, quy mô).** Truyền địa điểm vào công cụ dựng Plan như công cụ tìm công ty đang làm. Bộ lọc nào không hỗ trợ: nói 1 câu + phương án gần nhất (vd. "lọc theo tỉnh: Đà Nẵng, Huế, Quảng Nam…") và hỏi trước khi chạy. Mỗi lượt sửa Plan phải tìm lại và nói rõ đã đổi gì. (AG-002, AG-004)
4. **Có công cụ đọc URL; nếu đọc lỗi thì nói đúng một câu "không mở được trang" và hỏi người dùng bán gì, kèm gợi ý.** (AG-005)
5. **Mỗi lượt kết thúc bằng thẻ Plan hoặc đúng 1 câu hỏi một ý kèm 2–4 gợi ý bấm được.** (AG-007, AG-008)
