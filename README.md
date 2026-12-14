# VideoNote · Soạn thông tin video

Ứng dụng tiếng Việt để soạn tiêu đề, mô tả và hashtag YouTube. Bạn có thể nhập hoặc dán tiếng Việt, tiếng Anh, 中文, 한국어 và 日本語 trong cùng một ô. Bản xem trước hiển thị đúng văn bản đã nhập.

## Chạy thử trên máy

Nếu dùng tệp ZIP, hãy giải nén trước. Giữ `index.html`, `styles.css`, `app.js` và ảnh minh họa `sunset.webp` trong cùng một thư mục. Có thể mở trực tiếp `index.html` để dùng ngay. Để chạy qua localhost, mở terminal tại thư mục đó và chạy lệnh sau với Python 3.

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Mở [ứng dụng trên localhost](http://127.0.0.1:8000/) bằng trình duyệt. Nhấn Ctrl+C trong terminal để dừng máy chủ. Dùng localhost hoặc HTTPS để trình duyệt có thể cấp quyền clipboard và lưu dữ liệu theo địa chỉ trang.

## Sử dụng

- Nhập nội dung vào ô **Tiêu đề** và **Mô tả**. Tiêu đề chứa tối đa 100 ký tự, kể cả khoảng trắng và dấu `#`. Trình duyệt hỗ trợ `Intl.Segmenter` sẽ đếm theo cụm ký tự Unicode, chẳng hạn chữ có dấu kết hợp. Trình duyệt cũ hơn đếm theo điểm mã Unicode.
- Nút **Dán** chèn tại vị trí con trỏ hoặc thay vùng chọn. Nút **Sao chép** lấy toàn bộ nội dung của ô. Nếu trình duyệt chặn clipboard, dùng Ctrl+V hoặc Ctrl+C tại ô được đưa vào tiêu điểm (⌘V hoặc ⌘C trên Mac).
- Nút **Sao chép tất cả** lấy tiêu đề và mô tả, cách nhau một dòng trống. Nếu chỉ có một ô chứa văn bản, ứng dụng chỉ sao chép ô đó. Khi trình duyệt chặn quyền sao chép, một hộp thoại mở ra với toàn bộ văn bản được chọn sẵn.
- Mỗi ô có thanh công cụ riêng với các nút **Dán**, **Sao chép**, **Chọn hashtag** và biểu tượng thùng rác. Nút thùng rác bên trong ô xóa nội dung ô đó. Nút **Thùng rác** trên thanh đầu trang mở các mục đã xóa.
- **Xem trước** cập nhật khi gõ và tô màu hashtag. Mô tả dài có thể cuộn riêng. Dùng nút bốn góc để phóng to và nhấn **Esc** hoặc **×** để quay về vị trí đang đọc. Ảnh phong cảnh là hình minh họa có sẵn, không đi kèm văn bản khi sao chép hay xuất dữ liệu. Trên màn hình hẹp, phần xem trước nằm dưới khu vực soạn thảo.
- Khi thư viện trống, bạn có thể bấm **Chọn hashtag → Tạo thư mục** ngay trong ô tiêu đề hoặc mô tả. Thêm từ khóa rồi đóng cửa sổ thư mục để chèn hashtag vào đúng ô đang soạn.
- Chọn **Tạo thư mục** trong **Thư viện hashtag**. Thư mục mới xuất hiện ngay trong thư viện và mở sẵn khung nhập nhiều từ khóa. Dấu cách, tab và xuống dòng phân tách từ khóa. Ví dụ, `#shorts du_lịch 日本語` tạo `#shorts`, `#du_lịch` và `#日本語`. Từ khóa có ký tự không hợp lệ được giữ trong ô để sửa.
- Bấm một lần vào thư mục để mở. Sau khi đóng cửa sổ, thư mục vừa mở vẫn được chọn để dùng nút **Sửa** hoặc **Xóa** ở thư viện.
- Trong cửa sổ thư mục, các hashtag xếp ngang theo độ dài chữ và tự xuống dòng khi thiếu chỗ. Bấm vào một hashtag để hiện khung chọn rồi dùng nút **Sửa** hoặc **Xóa** trên thanh công cụ. Dùng **Thêm từ khóa** để mở ô nhập. Nút hình ô vuông ở góc trên phóng to cửa sổ trong trình duyệt và cho phép khôi phục kích thước ban đầu.
- Khi nhập hàng loạt, các bản trùng được giữ để bạn duyệt. Mở một thư mục và bấm **Kiểm tra trùng** trên thanh công cụ. Hộp kết quả liệt kê các hashtag trùng trong toàn thư viện, số bản và thư mục liên quan. So trùng không phân biệt hoa thường. **Xóa bản trùng** giữ bản thêm đầu tiên của mỗi hashtag và giữ dấu sao nếu đã đánh dấu. Bấm **X** để đóng kết quả và giữ nguyên các bản.
- **Tiêu đề** và **Mô tả** dùng cùng một bảng **Chọn hashtag**. Bấm tên thư mục để xem thẻ. Mỗi trang thư mục có tối đa 2 hàng, tối đa 8 thư mục mỗi hàng trên màn hình rộng. Dùng **Trước** và **Sau** để chuyển trang thư mục. Danh sách hashtag có bộ chuyển trang riêng và hiển thị tối đa 8 thẻ mỗi trang. Màn hình hẹp tự giảm số cột.
- Danh sách của thư mục hiển thị cả thẻ thường và thẻ có sao theo thứ tự đã thêm. Bấm **Đã đánh dấu sao** để chỉ xem thẻ có sao. **Thêm toàn bộ** áp dụng cho các thẻ khớp bộ lọc trên mọi trang và chưa có trong ô đang soạn.
- Chỉnh sửa hoặc xóa thẻ trong thư viện chỉ ảnh hưởng đến lần chọn sau. Xóa thư mục đưa thẻ của thư mục đó về **Chưa phân loại**. Xóa toàn bộ hashtag giữ lại các thư mục.

## Hoàn tác và Thùng rác

- Khi xóa, thanh thông báo nổi trong **5 giây** ở phía dưới màn hình. Nếu vị trí này che thanh công cụ hoặc danh sách thư mục, thông báo chuyển lên phía trên. Bấm **Hoàn tác** để khôi phục lần xóa gần nhất hoặc **×** để đóng thông báo. Với ô vừa xóa đang trống và có con trỏ, bạn cũng có thể nhấn **Ctrl+Z** hoặc **⌘Z** trong thời gian đó. Nhập nội dung mới vào ô sẽ ẩn thông báo.
- Mở **Thùng rác** trên thanh đầu trang, hoặc **Đã xóa** trên điện thoại. Danh sách xếp theo thời gian, mới nhất ở trên. Bấm dòng có mũi tên để xem đầy đủ nội dung dài. Mỗi lần xóa nhiều hashtag, lọc bỏ các bản trùng hoặc xóa nhiều thư mục được lưu thành một mục để khôi phục cùng lúc.
- Dùng **Khôi phục** để lấy lại tiêu đề, mô tả, hashtag hoặc thư mục. Nếu ô đã có nội dung khác, ứng dụng hỏi trước khi chuyển nội dung hiện tại vào Thùng rác và đưa nội dung cũ về ô. Việc sửa văn bản trực tiếp bằng bàn phím không tạo mục trong Thùng rác.
- Khi khôi phục thư mục, các hashtag từ thư mục đó còn ở **Chưa phân loại** sẽ quay về. Các thẻ bạn đã chuyển sang thư mục khác vẫn ở vị trí mới. Nếu trùng tên thư mục, ứng dụng thêm số thứ tự. Hashtag được khôi phục khi thư mục gốc không còn sẽ nằm ở **Chưa phân loại**.
- Bấm biểu tượng thùng rác cạnh một mục để **Xóa vĩnh viễn**, hoặc **Dọn thùng rác** để xóa mọi mục. Cả hai thao tác đều yêu cầu xác nhận. Sau khi xác nhận, không thể hoàn tác.
- Các mục đã xóa được lưu riêng trong trình duyệt và vẫn còn sau khi tải lại. Ứng dụng không tự dọn theo thời gian. Tệp JSON xuất ra không chứa các mục này. Nếu trình duyệt hết dung lượng hoặc chặn lưu, ứng dụng sẽ báo lỗi và giữ nguyên dữ liệu thay vì xóa.

## Tự lưu và sao lưu

- Ứng dụng tự lưu sau mỗi thay đổi và khôi phục khi tải lại trang. Dữ liệu lưu trong `localStorage` theo địa chỉ trang. Bản chạy ở localhost và bản GitHub Pages có bộ dữ liệu riêng.
- Bấm **Xuất dữ liệu** để tải tệp `soan-thong-tin-video.json`. Tệp gồm tiêu đề, mô tả, thư mục, hashtag và trạng thái sao.
- Bấm **Nhập dữ liệu**, chọn tệp JSON đã xuất rồi kiểm tra thông tin trong hộp xem trước. Bấm **Nhập dữ liệu** trong hộp để thay thế bản nháp và thư viện hiện tại. Bấm **Hủy** hoặc đóng hộp để giữ dữ liệu đang mở.
- Khi trình duyệt báo lỗi tự lưu, phần nội dung đang mở vẫn có thể xuất ra tệp. Bản sao lưu có thể dùng để chuyển dữ liệu sang địa chỉ trang hoặc trình duyệt khác.
- Ứng dụng đọc được bản nháp từ phiên bản trước. Dữ liệu gốc của phiên bản đó nằm ở khóa `soan-thong-tin-video:v1` trong mục **Local Storage** của công cụ dành cho nhà phát triển.

## Triển khai trên GitHub Pages

1. Thêm `index.html`, `styles.css`, `app.js` và `sunset.webp` vào thư mục gốc của nhánh xuất bản, ví dụ `main`. Nếu muốn dùng nguồn `/docs`, đặt cả bốn tệp vào thư mục `docs`. Tệp `index.html` phải nằm ngay trong thư mục được chọn.
2. Trong kho mã trên GitHub, vào **Settings → Pages**. Trong **Build and deployment**, chọn **Deploy from a branch**.
3. Chọn nhánh chứa mã và thư mục **/ (root)** hoặc **/docs** theo vị trí của `index.html`, rồi chọn **Save**.
4. Khi triển khai hoàn tất, mở địa chỉ trong **Settings → Pages**. Với một kho mã dự án, địa chỉ thường có dạng `https://TEN-TAI-KHOAN.github.io/TEN-KHO-MA/`. CSS và JavaScript dùng đường dẫn tương đối nên tải được từ đường dẫn con.

[Tài liệu cấu hình nguồn xuất bản của GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## Hiệu năng trước và sau lần tối ưu mã

Các số liệu sau được ghi trước đợt thiết kế lại giao diện VideoNote. Kết quả kiểm tra giao diện mới nằm ở cuối tài liệu.

Đo trên cùng máy với Chromium Headless 158, localhost, khung nhìn 1440 × 900, tắt cache tài nguyên và giảm tốc CPU 4×. Bản gốc được chụp lại trước khi sửa. Hai bộ thư viện có 1.000 và 5.000 hashtag, với thư mục thử chứa lần lượt 400 và 2.000 thẻ. Mô tả mẫu có 95 dòng và 5.691 đơn vị UTF-16, gồm văn bản đa ngôn ngữ, emoji và hashtag. Mỗi lượt dán thêm khoảng 3.000 đơn vị UTF-16.

Mỗi ô ghi **trung vị / p95**, đơn vị mili giây. Mốc mở trang là sự kiện `DOMContentLoaded`, khi mã đã gắn xử lý cho các ô soạn. Các thao tác được đo từ lúc phát sự kiện đến khi DOM và bố cục liên quan cập nhật. Mỗi bộ dữ liệu có 9 lượt tải, 36 lượt gõ, 12 lượt dán hoặc mở hoặc chọn, và 24 lượt đổi trang hoặc đánh sao khi thao tác tương ứng có sẵn.

| Thao tác | Bản nháp trống · trước → sau | 1.000 hashtag · trước → sau | 5.000 hashtag · trước → sau |
| --- | --- | --- | --- |
| Mở trang | 23,6 / 24,4 → 23,0 / 25,0 | 31,3 / 34,4 → 33,4 / 35,4 | 35,2 / 39,8 → 36,8 / 39,7 |
| Gõ liên tục | 1,7 / 2,3 → 1,4 / 2,2 | 23,8 / 27,0 → 11,3 / 13,1 | 27,3 / 30,1 → 13,8 / 15,1 |
| Dán mô tả | 13,0 / 86,3 → 13,8 / 84,4 | 35,2 / 49,7 → 24,3 / 38,2 | 38,6 / 54,8 → 26,8 / 40,3 |
| Mở thư mục đến khi thấy nhóm thẻ đầu | — | 21,5 / 33,6 → 9,8 / 20,2 | 82,0 / 105,2 → 10,4 / 19,9 |
| Thư mục hiển thị đủ mọi thẻ | — | 21,5 / 33,6 → 36,2 / 49,8 | 82,1 / 105,2 → 175,5 / 215,4 |
| Mở bảng chọn hashtag | — | 13,4 / 25,4 → 12,0 / 21,7 | 13,1 / 28,1 → 13,1 / 28,0 |
| Chọn thư mục trong bảng chọn | — | 3,8 / 8,7 → 3,1 / 6,9 | 4,9 / 9,8 → 3,9 / 11,9 |
| Chuyển trang hashtag | — | 3,2 / 3,6 → 2,6 / 3,7 | 4,0 / 5,0 → 2,6 / 3,8 |
| Gắn hoặc bỏ sao khi xem toàn bộ thẻ | — | 5,6 / 6,6 → 1,2 / 1,9 | 11,5 / 12,5 → 4,8 / 5,8 |
| Tác vụ luồng chính từ 50 ms | 1 → 1 lượt | 12 → 1 lượt | 24 → 3 lượt |

Với 5.000 hashtag, lượt gõ điển hình dành 2,2 ms để dựng xem trước ở bản gốc và 0,2 ms ở bản tối ưu, kể cả phần đếm theo dòng ở bản tối ưu. Phần đếm Unicode riêng giảm từ 1,1 xuống 0,2 ms mỗi lần khi gõ. `JSON.stringify` giảm từ 1,2 xuống dưới 0,1 ms ở lượt điển hình khi gõ. `localStorage.setItem` đo được 2,3 → 2,2 ms. Khi chuyển trang, thời gian lọc điển hình giảm từ 0,8 xuống dưới 0,1 ms. Khi mở thư mục, thời gian sắp xếp thẻ giảm từ 1,2 xuống 0,1 ms.

Bản xem trước tái sử dụng các dòng còn giống nhau. Tự lưu tái sử dụng phần JSON của thư viện và ghi đồng bộ mỗi lần nội dung thực sự đổi. Bảng chọn dùng lại kết quả lấy theo thư mục và chỉ cập nhật nút sao đang bấm khi xem toàn bộ thẻ. Thư mục hiện tối đa 96 thẻ ở lượt đầu rồi thêm tối đa 256 thẻ mỗi khung hình. Cách nạp theo lô giảm thời gian chờ để bắt đầu thao tác, đồng thời tăng thời gian chờ để thấy đủ 2.000 thẻ.

Chưa đo bàn phím vật lý, clipboard của hệ điều hành, thời gian hiển thị trên thiết bị thật hoặc tốc độ tải qua GitHub Pages. Bài đo dùng sự kiện do Chromium tự động hóa, clipboard giả lập và số liệu DOM thay cho thời gian vẽ điểm ảnh. Bộ lọc sao được kiểm thử chức năng ở hai trạng thái.

## Kết quả kiểm tra

| Hạng mục | Kết quả trên Chromium 158 |
| --- | --- |
| Giao diện VideoNote | Kiểm tra chiều rộng trang, thanh thao tác và vùng cuộn khi có mô tả dài ở 21 độ rộng từ 320 đến 1.920 px. Kiểm tra phóng to và đóng bản xem trước, khôi phục vị trí cuộn và tiêu điểm. |
| Thao tác mới | Kiểm tra tạo thư mục đầu tiên từ bảng chọn và chèn hashtag, sao chép cả bản nháp, chọn sẵn nội dung khi bị từ chối quyền clipboard, hoàn tác việc xóa ô và tự lưu lại nội dung. |
| Thùng rác | Đo thời gian ẩn và vị trí các ô khi thông báo xuất hiện. Kiểm tra hoàn tác liên tiếp, giữ nội dung mới khi khôi phục, giữ dấu sao, tải lại, khôi phục theo nhóm, lỗi ghi bộ nhớ, hủy hoặc xác nhận xóa vĩnh viễn. |
| Văn bản đa ngôn ngữ | Dán riêng từng ngôn ngữ và dán nội dung Việt, Anh, Trung, Hàn, Nhật trong cùng một bản nháp. So sánh nội dung trong ô nhập, phần xem trước và sau khi tải lại. |
| Giới hạn tiêu đề | Nhận 100 cụm ký tự và từ chối cụm thứ 101. Kiểm tra khi nhập, dán, chèn hashtag và tải lại. Kiểm tra thay vùng chọn, chuẩn hóa văn bản dán nhiều dòng và các phím ←, Backspace, Delete, Ctrl+A. |
| IME | Kiểm tra ghép và xác nhận ký tự Trung, Hàn, Nhật qua giao diện kiểm thử của Chromium. Nội dung đang ghép được giữ cho đến khi xác nhận. |
| Dán và sao chép | Kiểm tra dữ liệu nhiều dòng, khoảng trắng, đúng ô và vùng chọn với Clipboard API giả lập. Khi quyền bị từ chối, ứng dụng trả tiêu điểm về ô và hiển thị phím tắt. |
| Thư mục và từ khóa | Kiểm tra thư mục mới xuất hiện ngay trong thư viện, mở bằng một lần bấm, hiển thị đúng hashtag của từng thư mục và phóng to, khôi phục cửa sổ. Kiểm tra thẻ ngắn nằm sát nhau và thẻ dài tự xuống dòng trên màn hình hẹp. Thử thêm từ khóa vào thư mục mới và thư mục có sẵn, gồm tiền tố `#`, khoảng trắng và ký tự không hợp lệ. |
| Bảng chọn | Kiểm tra cả Tiêu đề và Mô tả dùng cùng giao diện, nút thư mục hiển thị trực tiếp, tối đa 8 nút mỗi hàng và 2 hàng mỗi trang. Kiểm tra tối đa 8 hashtag mỗi trang, giữ vị trí khi đánh dấu sao, bố cục ở màn hình hẹp và chèn thẻ vào đúng ô. |
| Chỉnh sửa và xóa | Kiểm tra hai nút dùng chung áp dụng đúng cho thư mục hoặc hashtag đang chọn. Thử đổi tên, chuyển thư mục, xóa từng mục, xác nhận hoặc hủy khi xóa hàng loạt. Kiểm tra lại dữ liệu đã lưu và hashtag đã chèn trong bản nháp. |
| Hashtag trùng | Kiểm tra nút chỉ xuất hiện khi mở thư mục. Kiểm tra các bản trong và giữa nhiều thư mục, số bản, đóng bằng X và tải lại. Xóa bản dư bằng nút riêng, giữ bản đầu tiên, dấu sao và nội dung bản nháp. |
| Lưu trữ và giao diện | Kiểm tra chuyển dữ liệu cũ, lỗi ghi, dữ liệu JSON hỏng và nội dung HTML được hiển thị như văn bản. Chạy qua đường dẫn con trên localhost và kiểm tra giao diện ở chiều rộng 320, 390, 768 và 1440 px. |
| Điều hướng và cuộn | Kiểm tra bản nháp trống, mô tả dài, thứ tự Tab và Shift+Tab, mở bằng Enter, đóng bằng Escape và trả tiêu điểm về nút mở. Kiểm tra giảm chuyển động, vùng bấm 44 px, trạng thái đã chèn và thanh thao tác hộp thoại khi cuộn. |
| Xuất và nhập dữ liệu | Tải tệp JSON qua trình duyệt và nhập lại qua bộ chọn tệp. Kiểm tra tệp xuất từ bản trước, hủy xác nhận, tệp sai định dạng, khôi phục và tải lại. Thử nhập khi trình duyệt từ chối ghi. |
| Hồi quy sau tối ưu | Kiểm tra gõ và tải lại ngay trong cùng lượt, đếm Unicode khi sửa dòng giữa, giữ nút thẻ khi đổi tên và chuyển nhanh giữa thư mục lớn và nhỏ. Chạy lại các ca chèn hashtag, IME, bàn phím, JSON cũ, lỗi tự lưu và giao diện ở 320, 390, 768 và 1440 px. |

Kiểm tra clipboard dùng dữ liệu giả lập. Kiểm tra IME dùng giao diện của Chromium. Quyền clipboard và bàn phím IME của hệ điều hành có thể được thử trực tiếp khi mở bản chạy trên thiết bị của bạn.
